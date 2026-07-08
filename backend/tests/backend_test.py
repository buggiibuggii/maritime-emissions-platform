"""
Marine Emission Tracking Platform - Backend API tests.
Covers all endpoints from server.py against public REACT_APP_BACKEND_URL.
"""
import os
import io
import csv
import json
import time
import random
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    # fallback: read from frontend/.env for local testing
    import re
    from pathlib import Path
    env_path = Path("/app/frontend/.env")
    if env_path.exists():
        for line in env_path.read_text().splitlines():
            m = re.match(r"REACT_APP_BACKEND_URL=(.+)", line.strip())
            if m:
                BASE_URL = m.group(1).strip().rstrip("/")
                break

API = f"{BASE_URL}/api"


@pytest.fixture(scope="session")
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# ------------------------ Meta ------------------------ #
class TestMeta:
    def test_root_operational(self, client):
        r = client.get(f"{API}/")
        assert r.status_code == 200
        data = r.json()
        assert data["status"] == "operational"
        assert data["service"] == "Marine Emission Tracking Platform"
        assert "timestamp" in data
        assert "version" in data

    def test_fuels_list(self, client):
        r = client.get(f"{API}/fuels")
        assert r.status_code == 200
        fuels = r.json()
        assert isinstance(fuels, list)
        codes = {f["code"]: f for f in fuels}
        expected = {"HFO", "MDO", "MGO", "LNG", "LPG", "METHANOL"}
        assert expected.issubset(codes.keys()), f"missing fuels: {expected - codes.keys()}"
        assert codes["HFO"]["co2"] == 3.114
        assert codes["MDO"]["co2"] == 3.206
        assert codes["LNG"]["co2"] == 2.75

    def test_security_status(self, client):
        r = client.get(f"{API}/security/status")
        assert r.status_code == 200
        data = r.json()
        assert data["tls_in_transit"] is True
        assert "cipher_suite" in data
        assert isinstance(data["compliance"], list) and len(data["compliance"]) > 0


# ------------------------ Vessels ------------------------ #
class TestVessels:
    def test_list_seeded(self, client):
        r = client.get(f"{API}/vessels")
        assert r.status_code == 200
        vessels = r.json()
        assert isinstance(vessels, list)
        assert len(vessels) >= 8, f"expected >=8 seeded vessels, got {len(vessels)}"
        v0 = vessels[0]
        for k in ("id", "name", "imo", "vessel_type", "dwt", "main_fuel", "lat", "lon"):
            assert k in v0

    def test_create_get_delete_vessel(self, client):
        payload = {
            "name": "TEST_MV_PYTEST",
            "imo": f"IMO{random.randint(1000000, 9999999)}",
            "vessel_type": "Container Ship",
            "flag": "TEST",
            "dwt": 45000,
            "main_fuel": "HFO",
        }
        r = client.post(f"{API}/vessels", json=payload)
        assert r.status_code == 200, r.text
        v = r.json()
        vid = v["id"]
        assert v["name"] == payload["name"]
        assert -60 <= v["lat"] <= 60
        assert -180 <= v["lon"] <= 180

        # GET verify
        g = client.get(f"{API}/vessels/{vid}")
        assert g.status_code == 200
        assert g.json()["name"] == payload["name"]

        # DELETE
        d = client.delete(f"{API}/vessels/{vid}")
        assert d.status_code == 200
        assert d.json()["ok"] is True

        # GET → 404
        g2 = client.get(f"{API}/vessels/{vid}")
        assert g2.status_code == 404

    def test_get_missing_vessel_404(self, client):
        r = client.get(f"{API}/vessels/non-existent-id-xyz")
        assert r.status_code == 404

    def test_delete_missing_vessel_404(self, client):
        r = client.delete(f"{API}/vessels/non-existent-id-xyz")
        assert r.status_code == 404


# ------------------------ Voyages ------------------------ #
class TestVoyages:
    def test_list_seeded(self, client):
        r = client.get(f"{API}/voyages?limit=500")
        assert r.status_code == 200
        vs = r.json()
        # seed inserts 120 voyages
        assert len(vs) >= 100, f"expected ~120 voyages, got {len(vs)}"
        v = vs[0]
        for k in ("id", "vessel_id", "co2_tons", "sox_tons", "nox_tons", "cii_rating", "fuel_consumed_tons"):
            assert k in v
        assert v["cii_rating"] in ("A", "B", "C", "D", "E", "N/A")

    def test_create_voyage_computes_emissions(self, client):
        vessels = client.get(f"{API}/vessels").json()
        vessel = vessels[0]
        payload = {
            "vessel_id": vessel["id"],
            "origin_port": "SGSIN",
            "destination_port": "NLRTM",
            "distance_nm": 8300,
            "fuel_type": "HFO",
            "fuel_consumed_tons": 100.0,
            "cargo_tons": 40000,
            "average_speed_knots": 15,
        }
        r = client.post(f"{API}/voyages", json=payload)
        assert r.status_code == 200, r.text
        v = r.json()
        # HFO co2=3.114, so 100t -> 311.4 tCO2
        assert v["co2_tons"] == pytest.approx(311.4, abs=0.01)
        assert v["sox_tons"] == pytest.approx(5.0, abs=0.01)   # 0.05 * 100
        assert v["nox_tons"] == pytest.approx(8.7, abs=0.01)   # 0.087 * 100
        assert v["cii_rating"] in ("A", "B", "C", "D", "E", "N/A")
        assert v["vessel_name"] == vessel["name"]

        # cleanup
        client.delete(f"{API}/voyages/{v['id']}")

    def test_create_voyage_missing_vessel(self, client):
        r = client.post(f"{API}/voyages", json={
            "vessel_id": "does-not-exist",
            "origin_port": "A", "destination_port": "B",
            "distance_nm": 1000, "fuel_type": "HFO", "fuel_consumed_tons": 10,
        })
        assert r.status_code == 404

    def test_voyage_anomaly_alert(self, client):
        # create dedicated vessel for isolation
        payload = {
            "name": "TEST_ANOMALY_VESSEL",
            "imo": f"IMO{random.randint(1000000, 9999999)}",
            "vessel_type": "Tanker",
            "dwt": 60000,
            "main_fuel": "HFO",
        }
        v = client.post(f"{API}/vessels", json=payload).json()
        vid = v["id"]

        try:
            # baseline: 5 normal voyages: 20 tons / 1000nm = 0.02
            for _ in range(5):
                client.post(f"{API}/voyages", json={
                    "vessel_id": vid,
                    "origin_port": "AAA", "destination_port": "BBB",
                    "distance_nm": 1000, "fuel_type": "HFO",
                    "fuel_consumed_tons": 20.0,
                }).raise_for_status()

            # anomalous voyage: much higher fuel/nm ratio (> 1.25x median)
            r = client.post(f"{API}/voyages", json={
                "vessel_id": vid,
                "origin_port": "AAA", "destination_port": "BBB",
                "distance_nm": 1000, "fuel_type": "HFO",
                "fuel_consumed_tons": 60.0,   # 3x baseline
            })
            assert r.status_code == 200

            # verify alert created
            alerts = client.get(f"{API}/alerts?only_open=true").json()
            anomaly = [a for a in alerts if a.get("vessel_id") == vid and a.get("category") == "fuel_anomaly"]
            assert len(anomaly) >= 1, "expected fuel_anomaly alert for anomalous voyage"
        finally:
            client.delete(f"{API}/vessels/{vid}")


# ------------------------ Emissions ------------------------ #
class TestEmissions:
    def test_calculate_hfo(self, client):
        r = client.post(f"{API}/emissions/calculate", json={
            "fuel_type": "HFO",
            "fuel_consumed_tons": 100,
        })
        assert r.status_code == 200
        data = r.json()
        assert data["co2_tons"] == pytest.approx(311.4, abs=0.01)
        assert data["fuel_type"] == "HFO"
        assert "equivalent_cars_year" in data

    def test_calculate_lng(self, client):
        r = client.post(f"{API}/emissions/calculate", json={
            "fuel_type": "lng",
            "fuel_consumed_tons": 100,
        })
        assert r.status_code == 200
        assert r.json()["co2_tons"] == pytest.approx(275.0, abs=0.01)

    def test_calculate_with_intensity(self, client):
        r = client.post(f"{API}/emissions/calculate", json={
            "fuel_type": "MDO",
            "fuel_consumed_tons": 50,
            "distance_nm": 2000,
            "cargo_tons": 30000,
        })
        assert r.status_code == 200
        data = r.json()
        assert "intensity_g_per_tonne_nm" in data

    def test_calculate_unsupported_fuel(self, client):
        r = client.post(f"{API}/emissions/calculate", json={
            "fuel_type": "COAL",
            "fuel_consumed_tons": 100,
        })
        assert r.status_code == 400


# ------------------------ Analytics ------------------------ #
class TestAnalytics:
    def test_summary(self, client):
        r = client.get(f"{API}/analytics/summary")
        assert r.status_code == 200
        d = r.json()
        for k in ("vessels", "voyages_total", "alerts_open", "total_co2_tons",
                  "total_fuel_tons", "total_distance_nm", "recent_30d_co2_tons",
                  "trend_pct_vs_prev_30d"):
            assert k in d, f"missing key {k}"
        assert d["vessels"] >= 8
        assert d["total_co2_tons"] > 0

    def test_trends_default_90d(self, client):
        r = client.get(f"{API}/analytics/trends")
        assert r.status_code == 200
        buckets = r.json()
        assert len(buckets) == 90
        assert set(buckets[0].keys()) >= {"date", "co2", "fuel", "voyages"}

    def test_trends_custom(self, client):
        r = client.get(f"{API}/analytics/trends?days=30")
        assert r.status_code == 200
        assert len(r.json()) == 30

    def test_breakdown(self, client):
        r = client.get(f"{API}/analytics/breakdown")
        assert r.status_code == 200
        d = r.json()
        assert "by_fuel" in d and isinstance(d["by_fuel"], list)
        assert "by_vessel" in d and isinstance(d["by_vessel"], list)
        assert "by_type" in d and isinstance(d["by_type"], list)
        assert len(d["by_fuel"]) > 0
        # Post-rename schema verification: inner field names must be present and typed correctly
        for row in d["by_fuel"]:
            assert set(row.keys()) == {"fuel", "co2"}, f"unexpected keys in by_fuel row: {row}"
            assert isinstance(row["fuel"], str)
            assert isinstance(row["co2"], (int, float))
        for row in d["by_vessel"]:
            assert set(row.keys()) == {"vessel", "co2", "voyages"}, f"unexpected keys in by_vessel row: {row}"
            assert isinstance(row["vessel"], str)
            assert isinstance(row["co2"], (int, float))
            assert isinstance(row["voyages"], int)
        for row in d["by_type"]:
            assert set(row.keys()) == {"type", "co2"}, f"unexpected keys in by_type row: {row}"
            assert isinstance(row["type"], str)
            assert isinstance(row["co2"], (int, float))
        # Totals from breakdown should approximately match sum of voyages co2
        voyages = client.get(f"{API}/voyages?limit=2000").json()
        total_co2 = sum(v["co2_tons"] for v in voyages)
        by_fuel_total = sum(r["co2"] for r in d["by_fuel"])
        by_type_total = sum(r["co2"] for r in d["by_type"])
        assert by_fuel_total == pytest.approx(total_co2, rel=0.01), \
            f"by_fuel total {by_fuel_total} != voyages total {total_co2}"
        assert by_type_total == pytest.approx(total_co2, rel=0.01), \
            f"by_type total {by_type_total} != voyages total {total_co2}"

    def test_summary_schema_fields(self, client):
        # Explicit re-check for the specific fields mentioned in the review request
        r = client.get(f"{API}/analytics/summary")
        assert r.status_code == 200
        d = r.json()
        for k in ("vessels", "voyages_total", "total_co2_tons", "total_fuel_tons",
                  "trend_pct_vs_prev_30d", "avg_intensity_g_per_tonne_nm"):
            assert k in d, f"missing key {k}"
        assert isinstance(d["vessels"], int)
        assert isinstance(d["voyages_total"], int)
        assert isinstance(d["total_co2_tons"], (int, float))
        assert isinstance(d["total_fuel_tons"], (int, float))


# ------------------------ Alerts ------------------------ #
class TestAlerts:
    def test_list_alerts(self, client):
        r = client.get(f"{API}/alerts")
        assert r.status_code == 200
        alerts = r.json()
        assert isinstance(alerts, list)

    def test_only_open_filter(self, client):
        r = client.get(f"{API}/alerts?only_open=true")
        assert r.status_code == 200
        for a in r.json():
            assert a["acknowledged"] is False

    def test_ack_alert(self, client):
        alerts = client.get(f"{API}/alerts?only_open=true").json()
        if not alerts:
            pytest.skip("no open alerts to ack")
        aid = alerts[0]["id"]
        r = client.post(f"{API}/alerts/{aid}/ack")
        assert r.status_code == 200
        assert r.json()["ok"] is True
        # verify persisted
        all_alerts = client.get(f"{API}/alerts").json()
        target = next((a for a in all_alerts if a["id"] == aid), None)
        assert target is not None
        assert target["acknowledged"] is True

    def test_ack_missing_alert_404(self, client):
        r = client.post(f"{API}/alerts/does-not-exist/ack")
        assert r.status_code == 404


# ------------------------ Reports ------------------------ #
class TestReports:
    def test_compliance_report(self, client):
        r = client.get(f"{API}/reports/compliance")
        assert r.status_code == 200
        d = r.json()
        assert d["framework"] == "IMO_CII"
        assert "rows" in d and len(d["rows"]) >= 8
        row = d["rows"][0]
        for k in ("vessel_name", "imo", "cii_rating", "total_co2_tons", "compliant"):
            assert k in row
        assert row["cii_rating"] in ("A", "B", "C", "D", "E", "N/A")

    def test_export_csv_voyages(self, client):
        r = client.get(f"{API}/reports/export?format=csv&kind=voyages")
        assert r.status_code == 200
        assert "text/csv" in r.headers.get("content-type", "")
        # verify parseable CSV
        reader = csv.DictReader(io.StringIO(r.text))
        rows = list(reader)
        assert len(rows) > 0
        assert "co2_tons" in reader.fieldnames

    def test_export_json_vessels(self, client):
        r = client.get(f"{API}/reports/export?format=json&kind=vessels")
        assert r.status_code == 200
        d = r.json()
        assert d["kind"] == "vessels"
        assert d["count"] >= 8
        assert isinstance(d["data"], list)


# ------------------------ Predictions ------------------------ #
class TestPredictions:
    def test_prediction(self, client):
        r = client.get(f"{API}/predictions/emissions")
        assert r.status_code == 200
        d = r.json()
        for k in ("model", "slope_tCO2_per_day", "r_squared", "history", "predictions"):
            assert k in d
        assert isinstance(d["history"], list) and len(d["history"]) > 0
        assert isinstance(d["predictions"], list) and len(d["predictions"]) == 30
        p0 = d["predictions"][0]
        for k in ("date", "predicted_co2", "lower", "upper"):
            assert k in p0


# ------------------------ Route optimization ------------------------ #
class TestRoutes:
    def test_optimize(self, client):
        vessel = client.get(f"{API}/vessels").json()[0]
        r = client.post(f"{API}/routes/optimize", json={
            "vessel_id": vessel["id"],
            "origin_port": "SGSIN",
            "destination_port": "NLRTM",
            "distance_nm": 8300,
            "cargo_tons": 30000,
        })
        assert r.status_code == 200
        d = r.json()
        assert len(d["scenarios"]) == 4
        assert "optimal" in d and "baseline" in d and "savings" in d
        # optimal should be min co2
        min_co2 = min(s["co2_tons"] for s in d["scenarios"])
        assert d["optimal"]["co2_tons"] == min_co2

    def test_optimize_missing_vessel(self, client):
        r = client.post(f"{API}/routes/optimize", json={
            "vessel_id": "nope",
            "origin_port": "A", "destination_port": "B",
            "distance_nm": 100,
        })
        assert r.status_code == 404


# ------------------------ Ports ------------------------ #
class TestPorts:
    def test_list_ports(self, client):
        r = client.get(f"{API}/ports")
        assert r.status_code == 200
        ports = r.json()
        assert len(ports) >= 8
        for k in ("id", "name", "unlocode", "lat", "lon", "edi_endpoint", "edi_status"):
            assert k in ports[0]

    def test_port_handshake(self, client):
        ports = client.get(f"{API}/ports").json()
        pid = ports[0]["id"]
        r = client.post(f"{API}/ports/{pid}/handshake")
        assert r.status_code == 200
        d = r.json()
        assert d["handshake_id"].startswith("EDI-")
        assert d["encrypted_channel"] is True
        assert "manifest_summary" in d
        m = d["manifest_summary"]
        for k in ("arrivals_next_24h", "departures_next_24h", "berth_availability_pct"):
            assert k in m

    def test_port_handshake_missing(self, client):
        r = client.post(f"{API}/ports/nope/handshake")
        assert r.status_code == 404


# ------------------------ Telemetry ------------------------ #
class TestTelemetry:
    def test_live_all(self, client):
        r = client.get(f"{API}/telemetry/live")
        assert r.status_code == 200
        d = r.json()
        assert "readings" in d and d["count"] == len(d["readings"])
        assert len(d["readings"]) >= 8
        reading = d["readings"][0]
        for k in ("engine_rpm", "engine_load_pct", "exhaust_gas_temp_c",
                  "fuel_flow_tph", "co2_flow_tph", "position"):
            assert k in reading

    def test_live_by_vessel(self, client):
        v = client.get(f"{API}/vessels").json()[0]
        r = client.get(f"{API}/telemetry/live?vessel_id={v['id']}")
        assert r.status_code == 200
        d = r.json()
        assert d["count"] == 1
        assert d["readings"][0]["vessel_id"] == v["id"]

    def test_live_missing_vessel_404(self, client):
        r = client.get(f"{API}/telemetry/live?vessel_id=does-not-exist")
        assert r.status_code == 404
