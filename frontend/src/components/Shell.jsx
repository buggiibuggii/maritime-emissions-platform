import { NavLink } from "react-router-dom";
import {
  PiChartBarBold,
  PiBoatBold,
  PiPathBold,
  PiCalculatorBold,
  PiFileTextBold,
  PiWarningBold,
  PiChartLineUpBold,
  PiCompassBold,
  PiAnchorBold,
  PiWaveSineBold,
  PiShieldCheckBold,
} from "react-icons/pi";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

const NAV = [
  { to: "/", label: "OVERVIEW", icon: PiChartBarBold, id: "nav-overview" },
  { to: "/fleet", label: "FLEET", icon: PiBoatBold, id: "nav-fleet" },
  { to: "/voyages", label: "VOYAGES", icon: PiPathBold, id: "nav-voyages" },
  { to: "/calculator", label: "EMISSION CALC", icon: PiCalculatorBold, id: "nav-calc" },
  { to: "/compliance", label: "COMPLIANCE", icon: PiFileTextBold, id: "nav-compliance" },
  { to: "/alerts", label: "ALERTS", icon: PiWarningBold, id: "nav-alerts" },
  { to: "/predictions", label: "ML FORECAST", icon: PiChartLineUpBold, id: "nav-predictions" },
  { to: "/routes", label: "ROUTE OPT", icon: PiCompassBold, id: "nav-routes" },
  { to: "/ports", label: "SMART PORTS", icon: PiAnchorBold, id: "nav-ports" },
  { to: "/telemetry", label: "TELEMETRY", icon: PiWaveSineBold, id: "nav-telemetry" },
  { to: "/security", label: "SECURITY", icon: PiShieldCheckBold, id: "nav-security" },
];

export default function Shell({ children }) {
  const [now, setNow] = useState(new Date());
  const [openAlerts, setOpenAlerts] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const loadOpenAlerts = useCallback(async (setter) => {
    try {
      const { data } = await api.get("/alerts", { params: { only_open: true } });
      setter(data.length);
    } catch (error) {
      console.error("[Shell] Failed to load open alerts:", error);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const safeSet = (n) => { if (mounted) setOpenAlerts(n); };
    loadOpenAlerts(safeSet);
    const t = setInterval(() => loadOpenAlerts(safeSet), 15000);
    return () => { mounted = false; clearInterval(t); };
  }, [loadOpenAlerts]);

  const utc = now.toISOString().slice(11, 19);

  return (
    <div className="min-h-screen flex bg-[#0A0A0A] text-[#F5F5F5]">
      {/* Sidebar */}
      <aside className="w-[240px] border-r border-[#27272A] bg-[#0A0A0A] flex-shrink-0 flex flex-col">
        <div className="border-b border-[#27272A] p-5" data-testid="brand-block">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-[#00E676] pulse-dot" />
            <span className="text-[10px] tracking-[0.3em] text-[#52525B]">SYS.ONLINE</span>
          </div>
          <h1 className="font-display text-2xl font-bold mt-2 leading-none uppercase">
            MARINE<br/>EMISSION<span className="text-[#00E676]">.</span>OS
          </h1>
          <div className="text-[10px] text-[#52525B] mt-2 tracking-widest">v1.0 // OPEN SOURCE</div>
        </div>

        <nav className="flex-1 py-2">
          {NAV.map(({ to, label, icon: Icon, id }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              data-testid={id}
              className={({ isActive }) =>
                `flex items-center gap-3 px-5 py-2.5 text-xs uppercase tracking-[0.15em] border-l-2 ` +
                (isActive
                  ? "bg-[#151515] border-[#00E676] text-[#00E676]"
                  : "border-transparent text-[#A1A1AA] hover:bg-[#151515] hover:text-[#F5F5F5]")
              }
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
              {to === "/alerts" && openAlerts > 0 && (
                <span
                  className="ml-auto text-[10px] px-1.5 py-0.5 border border-[#FF3B30] text-[#FF3B30]"
                  data-testid="nav-alerts-badge"
                >
                  {openAlerts}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-[#27272A] p-4 text-[10px] text-[#52525B] tracking-widest">
          <div>UTC {utc}</div>
          <div className="mt-1">CIPHER: AES-256-GCM</div>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 min-w-0 grid-bg">
        <div className="border-b border-[#27272A] px-8 py-3 flex items-center justify-between bg-[#0A0A0A]/80 sticky top-0 z-10 backdrop-blur">
          <div className="flex items-center gap-6 text-[10px] uppercase tracking-[0.25em] text-[#52525B]">
            <span>FLEET.EMISSION.CONTROL</span>
            <span className="text-[#00E676]">◉ LIVE</span>
            <span data-testid="header-utc">UTC {utc}</span>
          </div>
          <div className="flex items-center gap-4 text-[10px] uppercase tracking-[0.25em]">
            <span className="text-[#52525B]">IMO DCS</span>
            <span className="text-[#52525B]">EU MRV</span>
            <span className="text-[#00E676]">● COMPLIANT</span>
          </div>
        </div>
        <div className="p-8 relative">{children}</div>
      </main>
    </div>
  );
}
