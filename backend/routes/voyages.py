"""Voyage routes with automatic emission calc + anomaly detection."""
from typing import List, Optional
from fastapi import APIRouter, HTTPException

from core import (
    AlertItem,
    VoyageCreate,
    VoyageLog,
    calc_emissions,
    cii_rating,
    db,
    ensure_seed,
)

router = APIRouter(tags=["voyages"])


async def _maybe_raise_anomaly(vessel: dict, payload: VoyageCreate) -> None:
    """Compare new voyage fuel/nm to vessel's median. Insert alert if >1.25x."""
    all_voyages = await db.voyages.find({"vessel_id": payload.vessel_id}, {"_id": 0}).to_list(500)
    if len(all_voyages) < 5:
        return
    rates = [v["fuel_consumed_tons"] / max(v["distance_nm"], 1) for v in all_voyages]
    med = sorted(rates)[len(rates) // 2]
    current = payload.fuel_consumed_tons / max(payload.distance_nm, 1)
    if current > med * 1.25:
        alert = AlertItem(
            vessel_id=payload.vessel_id, vessel_name=vessel["name"],
            severity="warning", category="fuel_anomaly",
            message=f"Fuel consumption {round(current/med, 2)}x vessel baseline",
            metric=round(current, 4), threshold=round(med, 4),
        )
        await db.alerts.insert_one(alert.model_dump())


@router.get("/voyages", response_model=List[VoyageLog])
async def list_voyages(vessel_id: Optional[str] = None, limit: int = 200):
    await ensure_seed()
    q = {"vessel_id": vessel_id} if vessel_id else {}
    docs = await db.voyages.find(q, {"_id": 0}).sort("departure", -1).to_list(limit)
    return [VoyageLog(**d) for d in docs]


@router.post("/voyages", response_model=VoyageLog)
async def create_voyage(payload: VoyageCreate):
    vessel = await db.vessels.find_one({"id": payload.vessel_id}, {"_id": 0})
    if not vessel:
        raise HTTPException(404, "Vessel not found")
    em = calc_emissions(payload.fuel_type, payload.fuel_consumed_tons)
    rating = cii_rating(em["co2_tons"], payload.distance_nm, vessel["dwt"])
    voy = VoyageLog(
        **payload.model_dump(exclude_none=True),
        vessel_name=vessel["name"],
        co2_tons=em["co2_tons"], sox_tons=em["sox_tons"], nox_tons=em["nox_tons"],
        cii_rating=rating,
    )
    await db.voyages.insert_one(voy.model_dump())
    await _maybe_raise_anomaly(vessel, payload)
    return voy


@router.delete("/voyages/{voyage_id}")
async def delete_voyage(voyage_id: str):
    res = await db.voyages.delete_one({"id": voyage_id})
    if res.deleted_count == 0:
        raise HTTPException(404, "Voyage not found")
    return {"ok": True}
