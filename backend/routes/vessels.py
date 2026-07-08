"""Vessel CRUD routes."""
from typing import List
from fastapi import APIRouter, HTTPException

from core import Vessel, VesselCreate, _rng, db, ensure_seed

router = APIRouter(tags=["vessels"])


@router.get("/vessels", response_model=List[Vessel])
async def list_vessels():
    await ensure_seed()
    docs = await db.vessels.find({}, {"_id": 0}).to_list(500)
    return [Vessel(**d) for d in docs]


@router.post("/vessels", response_model=Vessel)
async def create_vessel(payload: VesselCreate):
    v = Vessel(**payload.model_dump(), lat=_rng.uniform(-60, 60), lon=_rng.uniform(-180, 180))
    await db.vessels.insert_one(v.model_dump())
    return v


@router.get("/vessels/{vessel_id}", response_model=Vessel)
async def get_vessel(vessel_id: str):
    doc = await db.vessels.find_one({"id": vessel_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Vessel not found")
    return Vessel(**doc)


@router.delete("/vessels/{vessel_id}")
async def delete_vessel(vessel_id: str):
    res = await db.vessels.delete_one({"id": vessel_id})
    if res.deleted_count == 0:
        raise HTTPException(404, "Vessel not found")
    return {"ok": True}
