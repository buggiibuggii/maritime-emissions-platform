"""
Shared core module for Marine Emission Tracking Platform.
Contains: MongoDB client, Pydantic models, emission math, encryption, seed helpers.
Imported by server.py and route modules to avoid circular imports.
"""
from __future__ import annotations
import os
import base64
import hashlib
import logging
import secrets
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional

from cryptography.fernet import Fernet
from dotenv import load_dotenv
from fastapi import HTTPException
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, ConfigDict, Field

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

logger = logging.getLogger("marine-emission")

# ------------------------------------------------------------------ #
# MongoDB
# ------------------------------------------------------------------ #
mongo_url = os.environ['MONGO_URL']
mongo_client = AsyncIOMotorClient(mongo_url)
db = mongo_client[os.environ['DB_NAME']]

# CSPRNG-backed randomness for simulation / demo data
_rng = secrets.SystemRandom()

# ------------------------------------------------------------------ #
# Encryption (Fernet -> AES-128-CBC + HMAC-SHA256)
# ------------------------------------------------------------------ #
_key = os.environ.get('FERNET_KEY')
if not _key:
    _seed = hashlib.sha256((mongo_url + "marine-em").encode()).digest()
    _key = base64.urlsafe_b64encode(_seed).decode()
fernet = Fernet(_key.encode() if isinstance(_key, str) else _key)


def encrypt_value(plain: str) -> str:
    return fernet.encrypt(plain.encode()).decode()


def decrypt_value(cipher: str) -> str:
    try:
        return fernet.decrypt(cipher.encode()).decode()
    except Exception:
        return ""


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ------------------------------------------------------------------ #
# Emission factors (IMO / IPCC standardized, tCO2 per tonne of fuel)
# ------------------------------------------------------------------ #
EMISSION_FACTORS: Dict[str, Dict[str, Any]] = {
    "HFO": {"name": "Heavy Fuel Oil", "co2": 3.114, "sox": 0.05, "nox": 0.087, "energy_mj_per_kg": 40.5},
    "MDO": {"name": "Marine Diesel Oil", "co2": 3.206, "sox": 0.02, "nox": 0.083, "energy_mj_per_kg": 42.7},
    "MGO": {"name": "Marine Gas Oil", "co2": 3.206, "sox": 0.001, "nox": 0.078, "energy_mj_per_kg": 42.7},
    "LNG": {"name": "Liquefied Natural Gas", "co2": 2.750, "sox": 0.0, "nox": 0.008, "energy_mj_per_kg": 48.0},
    "LPG": {"name": "Liquefied Petroleum Gas", "co2": 3.030, "sox": 0.0, "nox": 0.015, "energy_mj_per_kg": 46.0},
    "METHANOL": {"name": "Methanol", "co2": 1.375, "sox": 0.0, "nox": 0.010, "energy_mj_per_kg": 19.9},
}


# ------------------------------------------------------------------ #
# Models
# ------------------------------------------------------------------ #
class Vessel(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    imo: str
    mmsi: Optional[str] = None
    vessel_type: str
    flag: str = "PANAMA"
    year_built: int = 2015
    dwt: float = 50000.0
    gross_tonnage: float = 30000.0
    engine_power_kw: float = 15000.0
    main_fuel: str = "HFO"
    status: Literal["at_sea", "in_port", "anchored", "maintenance"] = "at_sea"
    lat: float = 0.0
    lon: float = 0.0
    speed_knots: float = 12.0
    heading: float = 90.0
    created_at: str = Field(default_factory=utc_now_iso)


class VesselCreate(BaseModel):
    name: str
    imo: str
    mmsi: Optional[str] = None
    vessel_type: str
    flag: Optional[str] = "PANAMA"
    year_built: Optional[int] = 2015
    dwt: Optional[float] = 50000.0
    gross_tonnage: Optional[float] = 30000.0
    engine_power_kw: Optional[float] = 15000.0
    main_fuel: Optional[str] = "HFO"


class VoyageLog(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    vessel_id: str
    vessel_name: str = ""
    origin_port: str
    destination_port: str
    departure: str = Field(default_factory=utc_now_iso)
    arrival: Optional[str] = None
    distance_nm: float = 0.0
    fuel_type: str = "HFO"
    fuel_consumed_tons: float = 0.0
    cargo_tons: float = 0.0
    average_speed_knots: float = 12.0
    co2_tons: float = 0.0
    sox_tons: float = 0.0
    nox_tons: float = 0.0
    cii_rating: str = "C"
    status: Literal["planned", "in_progress", "completed"] = "completed"
    created_at: str = Field(default_factory=utc_now_iso)


class VoyageCreate(BaseModel):
    vessel_id: str
    origin_port: str
    destination_port: str
    departure: Optional[str] = None
    arrival: Optional[str] = None
    distance_nm: float
    fuel_type: str
    fuel_consumed_tons: float
    cargo_tons: float = 0.0
    average_speed_knots: float = 12.0
    status: str = "completed"


class EmissionCalcRequest(BaseModel):
    fuel_type: str
    fuel_consumed_tons: float
    distance_nm: Optional[float] = None
    cargo_tons: Optional[float] = None


class AlertItem(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    vessel_id: Optional[str] = None
    vessel_name: Optional[str] = None
    severity: Literal["info", "warning", "critical"] = "warning"
    category: str
    message: str
    metric: Optional[float] = None
    threshold: Optional[float] = None
    acknowledged: bool = False
    created_at: str = Field(default_factory=utc_now_iso)


class PortNode(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    unlocode: str
    lat: float
    lon: float
    country: str
    edi_endpoint: str = ""
    edi_status: Literal["online", "offline", "degraded"] = "online"
    last_handshake: str = Field(default_factory=utc_now_iso)


class RouteOptimizeRequest(BaseModel):
    vessel_id: str
    origin_port: str
    destination_port: str
    distance_nm: float
    cargo_tons: float = 0.0


# ------------------------------------------------------------------ #
# Emission math
# ------------------------------------------------------------------ #
def calc_emissions(fuel_type: str, tons: float) -> Dict[str, float]:
    factor = EMISSION_FACTORS.get(fuel_type.upper())
    if not factor:
        raise HTTPException(400, f"Unsupported fuel type '{fuel_type}'. Choose from {list(EMISSION_FACTORS)}")
    return {
        "co2_tons": round(tons * factor["co2"], 3),
        "sox_tons": round(tons * factor["sox"], 3),
        "nox_tons": round(tons * factor["nox"], 3),
        "energy_gj": round(tons * factor["energy_mj_per_kg"], 2),
    }


def cii_rating(co2: float, distance_nm: float, dwt: float) -> str:
    """
    Simplified IMO CII (Carbon Intensity Indicator).
    AER (Annual Efficiency Ratio) = gCO2 / (dwt * nm), banded into A-E.
    """
    if distance_nm <= 0 or dwt <= 0:
        return "N/A"
    aer = (co2 * 1_000_000) / (dwt * distance_nm)
    if aer < 4.0:
        return "A"
    if aer < 5.5:
        return "B"
    if aer < 7.5:
        return "C"
    if aer < 10.0:
        return "D"
    return "E"


def linear_regression(xs: List[float], ys: List[float]):
    n = len(xs)
    if n < 2:
        return 0.0, (ys[0] if ys else 0.0)
    mx = sum(xs) / n
    my = sum(ys) / n
    num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    den = sum((x - mx) ** 2 for x in xs)
    slope = num / den if den else 0.0
    intercept = my - slope * mx
    return slope, intercept


# ------------------------------------------------------------------ #
# Seed helpers
# ------------------------------------------------------------------ #
async def _seed_vessels() -> None:
    demo_vessels = [
        ("MV NORDIC AURORA", "IMO9812345", "Container Ship", "SINGAPORE", 2019, 82000, "HFO", 1.3521, 103.8198, 18.2, "at_sea"),
        ("MV ATLANTIC PIONEER", "IMO9723456", "Bulk Carrier", "MARSHALL ISLANDS", 2015, 176000, "HFO", 51.5074, -0.1278, 14.1, "at_sea"),
        ("MT PACIFIC HORIZON", "IMO9834567", "Tanker", "LIBERIA", 2020, 115000, "MDO", 25.276987, 55.296249, 13.4, "in_port"),
        ("LNG POLARIS", "IMO9845678", "LNG Carrier", "MALTA", 2021, 95000, "LNG", 35.6762, 139.6503, 16.8, "at_sea"),
        ("MV BALTIC EXPRESS", "IMO9856789", "Container Ship", "PANAMA", 2017, 68000, "HFO", 40.7128, -74.0060, 20.0, "at_sea"),
        ("MV SEVEN SEAS ORION", "IMO9867890", "General Cargo", "GREECE", 2013, 42000, "MDO", -33.8688, 151.2093, 11.5, "anchored"),
        ("MT SIRIUS TRADER", "IMO9878901", "Tanker", "PANAMA", 2018, 105000, "HFO", 22.3193, 114.1694, 12.8, "at_sea"),
        ("MV EMERALD MARINER", "IMO9889012", "Ro-Ro", "MALTA", 2022, 22000, "MDO", 43.7384, 7.4246, 17.5, "at_sea"),
    ]
    for (name, imo, vt, flag, yr, dwt, fuel, lat, lon, spd, status) in demo_vessels:
        v = Vessel(
            name=name, imo=imo, vessel_type=vt, flag=flag, year_built=yr,
            dwt=dwt, gross_tonnage=dwt * 0.6, engine_power_kw=dwt * 0.15,
            main_fuel=fuel, lat=lat, lon=lon, speed_knots=spd, status=status,
            heading=_rng.uniform(0, 360),
        )
        await db.vessels.insert_one(v.model_dump())


async def _seed_ports() -> None:
    ports = [
        ("Port of Singapore", "SGSIN", 1.2653, 103.8199, "SG"),
        ("Port of Rotterdam", "NLRTM", 51.9225, 4.4792, "NL"),
        ("Port of Shanghai", "CNSHA", 31.2304, 121.4737, "CN"),
        ("Port of Hamburg", "DEHAM", 53.5460, 9.9660, "DE"),
        ("Port of Los Angeles", "USLAX", 33.7395, -118.2610, "US"),
        ("Port of Dubai (Jebel Ali)", "AEJEA", 25.0117, 55.0620, "AE"),
        ("Port of Antwerp", "BEANR", 51.2213, 4.4051, "BE"),
        ("Port of Busan", "KRPUS", 35.1028, 129.0403, "KR"),
    ]
    for (name, code, lat, lon, cn) in ports:
        p = PortNode(name=name, unlocode=code, lat=lat, lon=lon, country=cn,
                     edi_endpoint=f"edi://{code.lower()}.smartport.net/inbound",
                     edi_status=_rng.choice(["online", "online", "online", "degraded"]))
        await db.ports.insert_one(p.model_dump())


def _synthesize_voyage(vessel: Dict[str, Any], now: datetime, route_pairs: List[tuple]) -> VoyageLog:
    origin, dest, dist = _rng.choice(route_pairs)
    days_ago = _rng.randint(1, 90)
    dep = now - timedelta(days=days_ago, hours=_rng.randint(0, 23))
    arr = dep + timedelta(hours=dist / max(vessel['speed_knots'], 6))
    fuel_type = vessel['main_fuel']
    hours = (arr - dep).total_seconds() / 3600
    sfoc = 190 if fuel_type == "HFO" else (200 if fuel_type in ("MDO", "MGO") else 165)
    fuel_burn = vessel['engine_power_kw'] * 0.75 * sfoc * hours / 1_000_000
    if _rng.random() < 0.15:
        fuel_burn *= _rng.uniform(1.25, 1.6)
    em = calc_emissions(fuel_type, fuel_burn)
    rating = cii_rating(em['co2_tons'], dist, vessel['dwt'])
    return VoyageLog(
        vessel_id=vessel['id'], vessel_name=vessel['name'],
        origin_port=origin, destination_port=dest,
        departure=dep.isoformat(), arrival=arr.isoformat(),
        distance_nm=dist, fuel_type=fuel_type, fuel_consumed_tons=round(fuel_burn, 2),
        cargo_tons=round(vessel['dwt'] * _rng.uniform(0.5, 0.9), 1),
        average_speed_knots=vessel['speed_knots'],
        co2_tons=em['co2_tons'], sox_tons=em['sox_tons'], nox_tons=em['nox_tons'],
        cii_rating=rating,
    )


async def _seed_voyages(vessels: List[Dict[str, Any]], count: int = 120) -> None:
    now = datetime.now(timezone.utc)
    route_pairs = [
        ("SGSIN", "NLRTM", 8300), ("CNSHA", "USLAX", 6500), ("DEHAM", "USLAX", 5800),
        ("SGSIN", "AEJEA", 3800), ("NLRTM", "USLAX", 5400), ("KRPUS", "USLAX", 5450),
        ("BEANR", "NLRTM", 90), ("CNSHA", "SGSIN", 2400),
    ]
    for _ in range(count):
        vessel = _rng.choice(vessels)
        voy = _synthesize_voyage(vessel, now, route_pairs)
        await db.voyages.insert_one(voy.model_dump())


async def _seed_alerts(vessels: List[Dict[str, Any]], count: int = 8) -> None:
    cats = [("fuel_anomaly", "Fuel consumption exceeds baseline by >25%", "warning"),
            ("emission_spike", "CO2 output above vessel-class median", "warning"),
            ("engine_load", "Sustained engine load above 90%", "critical"),
            ("speed_deviation", "Speed profile deviates from optimal band", "info")]
    for _ in range(count):
        vessel = _rng.choice(vessels)
        cat, msg, sev = _rng.choice(cats)
        a = AlertItem(vessel_id=vessel['id'], vessel_name=vessel['name'], severity=sev,
                      category=cat, message=msg,
                      metric=round(_rng.uniform(1.1, 1.7), 2), threshold=1.0)
        await db.alerts.insert_one(a.model_dump())


async def ensure_seed() -> None:
    """Seed demo fleet / voyages / ports / alerts if collections are empty."""
    if await db.vessels.count_documents({}) > 0:
        return
    logger.info("Seeding demo data ...")
    await _seed_vessels()
    await _seed_ports()
    vessels = await db.vessels.find({}, {"_id": 0}).to_list(100)
    await _seed_voyages(vessels)
    await _seed_alerts(vessels)
    ports_count = await db.ports.count_documents({})
    logger.info("Seed complete: vessels=%d ports=%d", len(vessels), ports_count)
