# Marine Emission Tracking Platform — PRD

## Original Problem Statement
Open-source marine emission tracking platform. Calculate CO2 from fuel consumption
and vessel logs, supporting HFO, MDO, LNG and other fuels using standardized emission
factors. Generate automated compliance reports (IMO CII / EU MRV), real-time analytics
dashboards, integration with APIs to pull vessel data, alerts for fuel efficiency
anomalies, data export for auditing, voyage planning / route optimization for fuel
efficiency, ML prediction of future emissions, smart port EDI integration, real-time
sensor telemetry from ship machinery, and end-to-end data security.

## User Choices
- Scope: **Full scope** (all features, mocked where needed)
- ML: **Simple statistical model (linear regression on history)**
- Vessel/sensor integrations: **Mocked with realistic simulated data**
- Auth: **Skipped for MVP**
- Design: **Modern industrial dashboard (dark, data-heavy)**

## Architecture
- Backend: FastAPI + MongoDB (motor async), `/api` prefix, port 8001
- Frontend: React 19 + Recharts + Phosphor Icons + Sonner, dark industrial theme
  (Oswald / JetBrains Mono, sharp corners, neon accents)
- Encryption: Fernet (AES-128-CBC + HMAC-SHA256) — KMS-ready abstraction
- No external paid APIs — all integrations mocked with deterministic simulated data

## Personas
- **Fleet Sustainability Manager** — reviews CO2 trends, compliance status
- **Voyage Planner** — runs route optimizer to lower fuel burn
- **Chief Engineer** — monitors live telemetry for engine efficiency
- **Compliance Officer** — exports CII / EU MRV reports for auditing

## Implemented (2026-02)
- Emission Factor Engine: HFO/MDO/MGO/LNG/LPG/METHANOL with CO2/SOx/NOx/energy
- Vessel registry (CRUD) with IMO, DWT, engine specs, flag
- Voyage logs with per-voyage emission computation and CII grading
- Anomaly detection (fuel-per-nm baseline breach → auto alerts)
- Analytics: 60-day trend line, fuel-mix pie, top emitters bar, per-vessel table
- IMO CII / EU MRV compliance report with AER computation and pass/fail
- CSV & JSON data export for voyages, vessels, compliance
- ML forecast (OLS linear regression) with 7/14/30/60-day horizon and CI band
- Route optimizer (4 speed scenarios, min-CO2 recommendation, savings %)
- Smart Port EDI registry + handshake simulation (UN/EDIFACT mocked)
- Live sensor telemetry stream (3s polling) — RPM, load, EGT, fuel/CO2 flow
- Security page: cipher suite, at-rest encryption status, compliance frameworks
- Comprehensive backend test suite (35/35 passing)

## Backlog
### P1
- Interactive Mapbox / Leaflet map with real vessel positions
- Weather routing integration (real API)
- Multi-tenant auth (JWT or Emergent Google Auth)
- PDF compliance report export
### P2
- WebSocket telemetry (replace polling)
- Advanced ML (Prophet / LSTM for seasonality)
- Bunker fuel price integration for cost dashboards
- Historical voyage playback on map
