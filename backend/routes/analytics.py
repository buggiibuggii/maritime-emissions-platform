"""Fleet analytics: summary aggregates, day-bucket trends, breakdowns."""
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter

from core import db, ensure_seed

router = APIRouter(prefix="/analytics", tags=["analytics"])


# --------------------------- helpers ------------------------------ #
def _aggregate_totals(voyages: List[Dict[str, Any]]) -> Dict[str, float]:
    return {
        "co2": sum(v["co2_tons"] for v in voyages),
        "sox": sum(v["sox_tons"] for v in voyages),
        "nox": sum(v["nox_tons"] for v in voyages),
        "fuel": sum(v["fuel_consumed_tons"] for v in voyages),
        "dist": sum(v["distance_nm"] for v in voyages),
        "cargo": sum(v["cargo_tons"] for v in voyages),
    }


def _co2_in_window(voyages: List[Dict[str, Any]], start_iso: str,
                   end_iso: Optional[str] = None) -> float:
    if end_iso:
        return sum(v["co2_tons"] for v in voyages if start_iso <= v["departure"] < end_iso)
    return sum(v["co2_tons"] for v in voyages if v["departure"] >= start_iso)


def _trend_pct(recent: float, prev: float) -> float:
    if prev <= 0:
        return 0.0
    return (recent - prev) / prev * 100


# --------------------------- endpoints ---------------------------- #
@router.get("/summary")
async def analytics_summary():
    await ensure_seed()
    voyages = await db.voyages.find({}, {"_id": 0}).to_list(1000)
    vessels = await db.vessels.count_documents({})
    alerts_open = await db.alerts.count_documents({"acknowledged": False})

    totals = _aggregate_totals(voyages)
    now = datetime.now(timezone.utc)
    cutoff_30 = (now - timedelta(days=30)).isoformat()
    cutoff_60 = (now - timedelta(days=60)).isoformat()
    recent_co2 = _co2_in_window(voyages, cutoff_30)
    prev_co2 = _co2_in_window(voyages, cutoff_60, cutoff_30)

    return {
        "vessels": vessels,
        "voyages_total": len(voyages),
        "alerts_open": alerts_open,
        "total_co2_tons": round(totals["co2"], 1),
        "total_sox_tons": round(totals["sox"], 2),
        "total_nox_tons": round(totals["nox"], 2),
        "total_fuel_tons": round(totals["fuel"], 1),
        "total_distance_nm": round(totals["dist"], 0),
        "total_cargo_tons": round(totals["cargo"], 0),
        "recent_30d_co2_tons": round(recent_co2, 1),
        "trend_pct_vs_prev_30d": round(_trend_pct(recent_co2, prev_co2), 2),
        "avg_intensity_g_per_tonne_nm": round(
            (totals["co2"] * 1_000_000) / max(totals["cargo"] * totals["dist"], 1), 3
        ),
    }


@router.get("/trends")
async def analytics_trends(days: int = 90):
    voyages = await db.voyages.find({}, {"_id": 0}).to_list(2000)
    now = datetime.now(timezone.utc)
    buckets: Dict[str, Dict[str, float]] = {}
    for i in range(days):
        d = (now - timedelta(days=days - 1 - i)).date().isoformat()
        buckets[d] = {"date": d, "co2": 0.0, "fuel": 0.0, "voyages": 0}
    for v in voyages:
        try:
            day = datetime.fromisoformat(v["departure"]).date().isoformat()
        except Exception:
            continue
        if day in buckets:
            buckets[day]["co2"] += v["co2_tons"]
            buckets[day]["fuel"] += v["fuel_consumed_tons"]
            buckets[day]["voyages"] += 1
    return [
        {"date": b["date"], "co2": round(b["co2"], 2),
         "fuel": round(b["fuel"], 2), "voyages": int(b["voyages"])}
        for b in buckets.values()
    ]


@router.get("/breakdown")
async def analytics_breakdown():
    voyages = await db.voyages.find({}, {"_id": 0}).to_list(2000)
    by_fuel: Dict[str, float] = {}
    by_vessel: Dict[str, Dict[str, Any]] = {}
    by_type: Dict[str, float] = {}
    vessels = {v["id"]: v for v in await db.vessels.find({}, {"_id": 0}).to_list(500)}
    for v in voyages:
        by_fuel[v["fuel_type"]] = by_fuel.get(v["fuel_type"], 0) + v["co2_tons"]
        key = v["vessel_id"]
        if key not in by_vessel:
            by_vessel[key] = {"vessel": v["vessel_name"], "co2": 0.0, "voyages": 0}
        by_vessel[key]["co2"] += v["co2_tons"]
        by_vessel[key]["voyages"] += 1
        vt = vessels.get(v["vessel_id"], {}).get("vessel_type", "Unknown")
        by_type[vt] = by_type.get(vt, 0) + v["co2_tons"]
    return {
        "by_fuel": [{"fuel": fuel, "co2": round(co2, 2)} for fuel, co2 in by_fuel.items()],
        "by_vessel": sorted(
            [{"vessel": d["vessel"], "co2": round(d["co2"], 2), "voyages": d["voyages"]}
             for d in by_vessel.values()],
            key=lambda x: x["co2"], reverse=True)[:15],
        "by_type": [{"type": vtype, "co2": round(co2, 2)} for vtype, co2 in by_type.items()],
    }
