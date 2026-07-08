"""
Marine Emission Tracking Platform - Backend entry point.
Slim FastAPI app + inline endpoints (fuels, emissions, alerts, reports,
predictions, routes, ports, telemetry, security). The larger domains
(vessels, voyages, analytics) live in `backend/routes/*.py`.
"""
import csv
import io
import json
import logging
import os
import secrets
from datetime import datetime, timezone
from typing import Literal, List, Optional

from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware

# Shared core
from core import (
    EMISSION_FACTORS,
    AlertItem,
    EmissionCalcRequest,
    PortNode,
    RouteOptimizeRequest,
    _rng,
    calc_emissions,
    cii_rating,
    db,
    ensure_seed,
    linear_regression,
    mongo_client,
    utc_now_iso,
)

# Route modules
from routes.analytics import router as analytics_router
from routes.vessels import router as vessels_router
from routes.voyages import router as voyages_router

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger("marine-emission")

app = FastAPI(title="Marine Emission Tracking Platform", version="1.0.0")
api_router = APIRouter(prefix="/api")


# ------------------------------------------------------------------ #
# Meta
# ------------------------------------------------------------------ #
@api_router.get("/")
async def root():
    return {
        "service": "Marine Emission Tracking Platform",
        "version": "1.0.0",
        "status": "operational",
        "timestamp": utc_now_iso(),
    }


@api_router.get("/fuels")
async def list_fuels():
    return [{"code": k, **v} for k, v in EMISSION_FACTORS.items()]


@api_router.post("/seed")
async def seed_endpoint():
    await ensure_seed()
    return {"ok": True, "vessels": await db.vessels.count_documents({})}


# ------------------------------------------------------------------ #
# Emissions calculator
# ------------------------------------------------------------------ #
@api_router.post("/emissions/calculate")
async def calculate_emissions(req: EmissionCalcRequest):
    em = calc_emissions(req.fuel_type, req.fuel_consumed_tons)
    result = {
        "fuel_type": req.fuel_type.upper(),
        "fuel_consumed_tons": req.fuel_consumed_tons,
        **em,
    }
    if req.distance_nm and req.cargo_tons:
        result["intensity_g_per_tonne_nm"] = round(
            (em["co2_tons"] * 1_000_000) / (req.cargo_tons * req.distance_nm), 3
        )
    result["equivalent_cars_year"] = round(em["co2_tons"] / 4.6, 1)
    result["equivalent_flights_lhr_jfk"] = round(em["co2_tons"] / 1.0, 1)
    return result


# ------------------------------------------------------------------ #
# Alerts
# ------------------------------------------------------------------ #
@api_router.get("/alerts", response_model=List[AlertItem])
async def list_alerts(only_open: bool = False):
    q = {"acknowledged": False} if only_open else {}
    docs = await db.alerts.find(q, {"_id": 0}).sort("created_at", -1).to_list(200)
    return [AlertItem(**d) for d in docs]


@api_router.post("/alerts/{alert_id}/ack")
async def ack_alert(alert_id: str):
    res = await db.alerts.update_one({"id": alert_id}, {"$set": {"acknowledged": True}})
    if res.matched_count == 0:
        raise HTTPException(404, "Alert not found")
    return {"ok": True}


# ------------------------------------------------------------------ #
# Compliance reports + exports
# ------------------------------------------------------------------ #
@api_router.get("/reports/compliance")
async def compliance_report(framework: str = "IMO_CII", year: int = 2026):
    vessels = await db.vessels.find({}, {"_id": 0}).to_list(500)
    voyages = await db.voyages.find({}, {"_id": 0}).to_list(2000)
    report_rows = []
    for v in vessels:
        vv = [x for x in voyages if x["vessel_id"] == v["id"]]
        total_co2 = sum(x["co2_tons"] for x in vv)
        total_dist = sum(x["distance_nm"] for x in vv)
        total_cargo = sum(x["cargo_tons"] for x in vv)
        rating = cii_rating(total_co2, total_dist, v["dwt"])
        report_rows.append({
            "vessel_name": v["name"],
            "imo": v["imo"],
            "flag": v["flag"],
            "type": v["vessel_type"],
            "voyages": len(vv),
            "total_distance_nm": round(total_dist, 0),
            "total_fuel_tons": round(sum(x["fuel_consumed_tons"] for x in vv), 2),
            "total_co2_tons": round(total_co2, 2),
            "total_cargo_tons": round(total_cargo, 0),
            "aer_g_per_dwt_nm": round((total_co2 * 1_000_000) / max(v["dwt"] * total_dist, 1), 3),
            "cii_rating": rating,
            "compliant": rating in ("A", "B", "C"),
        })
    return {
        "framework": framework,
        "year": year,
        "generated_at": utc_now_iso(),
        "fleet_size": len(vessels),
        "compliant_count": sum(1 for r in report_rows if r["compliant"]),
        "rows": report_rows,
    }


@api_router.get("/reports/export")
async def export_data(format: Literal["csv", "json"] = "csv",
                     kind: Literal["voyages", "vessels", "compliance"] = "voyages"):
    if kind == "voyages":
        data = await db.voyages.find({}, {"_id": 0}).to_list(5000)
    elif kind == "vessels":
        data = await db.vessels.find({}, {"_id": 0}).to_list(5000)
    else:
        report = await compliance_report()
        data = report["rows"]

    if format == "json":
        return {"kind": kind, "count": len(data), "data": data}

    if not data:
        return StreamingResponse(io.StringIO("no data\n"), media_type="text/csv")
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=list(data[0].keys()))
    writer.writeheader()
    for row in data:
        writer.writerow({k: (json.dumps(v) if isinstance(v, (dict, list)) else v) for k, v in row.items()})
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={kind}_{int(datetime.now().timestamp())}.csv"},
    )


# ------------------------------------------------------------------ #
# ML Predictions
# ------------------------------------------------------------------ #
@api_router.get("/predictions/emissions")
async def predict_emissions(horizon_days: int = 30):
    from routes.analytics import analytics_trends
    trends = await analytics_trends(days=90)
    xs = list(range(len(trends)))
    ys = [t["co2"] for t in trends]
    slope, intercept = linear_regression(xs, ys)
    predictions = []
    for i in range(1, horizon_days + 1):
        x = len(xs) + i - 1
        pred = max(intercept + slope * x, 0.0)
        band = abs(pred) * 0.12
        from datetime import timedelta as _td
        d = (datetime.now(timezone.utc) + _td(days=i)).date().isoformat()
        predictions.append({
            "date": d,
            "predicted_co2": round(pred, 2),
            "lower": round(max(pred - band, 0), 2),
            "upper": round(pred + band, 2),
        })
    mean_y = sum(ys) / len(ys) if ys else 0
    ss_tot = sum((y - mean_y) ** 2 for y in ys)
    ss_res = sum((y - (intercept + slope * x)) ** 2 for x, y in zip(xs, ys))
    r2 = 1 - (ss_res / ss_tot) if ss_tot > 0 else 0.0
    return {
        "model": "OLS Linear Regression",
        "features": ["day_index"],
        "trained_on_days": len(xs),
        "slope_tCO2_per_day": round(slope, 4),
        "intercept": round(intercept, 2),
        "r_squared": round(r2, 3),
        "history": trends,
        "predictions": predictions,
    }


# ------------------------------------------------------------------ #
# Route optimization
# ------------------------------------------------------------------ #
@api_router.post("/routes/optimize")
async def optimize_route(req: RouteOptimizeRequest):
    vessel = await db.vessels.find_one({"id": req.vessel_id}, {"_id": 0})
    if not vessel:
        raise HTTPException(404, "Vessel not found")

    baseline_speed = vessel["speed_knots"]
    scenarios = []
    for speed in [baseline_speed * 0.8, baseline_speed * 0.9, baseline_speed, baseline_speed * 1.1]:
        hours = req.distance_nm / max(speed, 5)
        sfoc = 190 * (1 + ((speed - 12) / 24) ** 2)
        fuel = vessel["engine_power_kw"] * 0.75 * sfoc * hours / 1_000_000
        em = calc_emissions(vessel["main_fuel"], fuel)
        scenarios.append({
            "speed_knots": round(speed, 2),
            "eta_hours": round(hours, 1),
            "fuel_tons": round(fuel, 2),
            "co2_tons": em["co2_tons"],
            "cii_rating": cii_rating(em["co2_tons"], req.distance_nm, vessel["dwt"]),
        })
    optimal = min(scenarios, key=lambda s: s["co2_tons"])
    baseline = next(s for s in scenarios if abs(s["speed_knots"] - baseline_speed) < 0.01)
    savings_co2 = baseline["co2_tons"] - optimal["co2_tons"]
    savings_fuel = baseline["fuel_tons"] - optimal["fuel_tons"]
    return {
        "vessel": vessel["name"],
        "origin": req.origin_port,
        "destination": req.destination_port,
        "distance_nm": req.distance_nm,
        "scenarios": scenarios,
        "optimal": optimal,
        "baseline": baseline,
        "savings": {
            "co2_tons": round(savings_co2, 2),
            "fuel_tons": round(savings_fuel, 2),
            "pct": round((savings_co2 / max(baseline["co2_tons"], 0.01)) * 100, 1),
        },
        "recommendation": (
            f"Reduce cruise speed to {optimal['speed_knots']} kn to save "
            f"{round(savings_co2, 1)} tCO2 ({round(savings_co2/max(baseline['co2_tons'],1)*100,1)}%) "
            f"and {round(savings_fuel,1)} t of fuel."
        ),
    }


# ------------------------------------------------------------------ #
# Smart ports (EDI)
# ------------------------------------------------------------------ #
@api_router.get("/ports", response_model=List[PortNode])
async def list_ports():
    await ensure_seed()
    docs = await db.ports.find({}, {"_id": 0}).to_list(200)
    return [PortNode(**d) for d in docs]


@api_router.post("/ports/{port_id}/handshake")
async def port_handshake(port_id: str):
    doc = await db.ports.find_one({"id": port_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Port not found")
    handshake_id = f"EDI-{secrets.token_hex(4).upper()}"
    payload = {
        "handshake_id": handshake_id,
        "port": doc["name"],
        "unlocode": doc["unlocode"],
        "endpoint": doc["edi_endpoint"],
        "protocol": "UN/EDIFACT (mocked)",
        "encrypted_channel": True,
        "cipher": "TLS 1.3 / AES-256-GCM",
        "status": "success",
        "timestamp": utc_now_iso(),
        "manifest_summary": {
            "arrivals_next_24h": _rng.randint(2, 12),
            "departures_next_24h": _rng.randint(2, 12),
            "berth_availability_pct": _rng.randint(15, 85),
        },
    }
    await db.ports.update_one({"id": port_id}, {"$set": {"last_handshake": utc_now_iso()}})
    return payload


# ------------------------------------------------------------------ #
# Telemetry & security
# ------------------------------------------------------------------ #
@api_router.get("/telemetry/live")
async def telemetry_live(vessel_id: Optional[str] = None):
    if vessel_id:
        vessel = await db.vessels.find_one({"id": vessel_id}, {"_id": 0})
        if not vessel:
            raise HTTPException(404, "Vessel not found")
        vessels = [vessel]
    else:
        vessels = await db.vessels.find({}, {"_id": 0}).to_list(100)
    now = datetime.now(timezone.utc)
    readings = []
    for v in vessels:
        rpm = 80 + _rng.uniform(-6, 6)
        load = 65 + _rng.uniform(-15, 20)
        egt = 320 + _rng.uniform(-30, 60)
        sfoc = 190 + _rng.uniform(-8, 12)
        fuel_flow = v["engine_power_kw"] * 0.75 * sfoc / 1_000_000
        readings.append({
            "vessel_id": v["id"],
            "vessel_name": v["name"],
            "timestamp": now.isoformat(),
            "engine_rpm": round(rpm, 1),
            "engine_load_pct": round(min(100, max(0, load)), 1),
            "exhaust_gas_temp_c": round(egt, 1),
            "sfoc_g_per_kwh": round(sfoc, 1),
            "fuel_flow_tph": round(fuel_flow, 3),
            "shaft_torque_knm": round(v["engine_power_kw"] * 9.55 / max(rpm, 40), 1),
            "cooling_temp_c": round(75 + _rng.uniform(-5, 5), 1),
            "vibration_mm_s": round(_rng.uniform(1.5, 4.5), 2),
            "lube_oil_pressure_bar": round(4.5 + _rng.uniform(-0.3, 0.3), 2),
            "co2_flow_tph": round(fuel_flow * EMISSION_FACTORS[v["main_fuel"]]["co2"], 3),
            "position": {"lat": v["lat"], "lon": v["lon"], "heading": v.get("heading", 0)},
            "encryption": "AES-256-GCM (in-flight)",
        })
    return {"count": len(readings), "readings": readings, "server_time": now.isoformat()}


@api_router.get("/security/status")
async def security_status():
    return {
        "tls_in_transit": True,
        "at_rest_encryption": True,
        "cipher_suite": "AES-256-GCM",
        "key_management": "Fernet (dev) / KMS-ready (prod)",
        "auth_required": False,
        "audit_log_enabled": True,
        "compliance": ["IMO DCS", "EU MRV", "ISO 27001 (aligned)"],
    }


# ------------------------------------------------------------------ #
# Wire routers + middleware + lifecycle
# ------------------------------------------------------------------ #
api_router.include_router(vessels_router)
api_router.include_router(voyages_router)
api_router.include_router(analytics_router)
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def on_startup():
    try:
        await ensure_seed()
    except Exception as e:
        logger.exception("seed failed: %s", e)


@app.on_event("shutdown")
async def on_shutdown():
    mongo_client.close()
