import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Panel, PageHeader, Stat, Badge, AsciiLoader } from "@/components/ui-primitives";
import {
  LineChart, Line, AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
  CartesianGrid,
} from "recharts";

const chartAxis = { stroke: "#52525B", fontSize: 10, fontFamily: "JetBrains Mono" };
const chartTip = {
  contentStyle: {
    background: "#0A0A0A",
    border: "1px solid #27272A",
    borderRadius: 0,
    fontFamily: "JetBrains Mono",
    fontSize: 11,
  },
  labelStyle: { color: "#A1A1AA" },
};

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [trends, setTrends] = useState([]);
  const [breakdown, setBreakdown] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [vessels, setVessels] = useState([]);

  const loadAll = useCallback(async () => {
    const [s, t, b, a, v] = await Promise.all([
      api.get("/analytics/summary"),
      api.get("/analytics/trends", { params: { days: 60 } }),
      api.get("/analytics/breakdown"),
      api.get("/alerts", { params: { only_open: true } }),
      api.get("/vessels"),
    ]);
    setSummary(s.data);
    setTrends(t.data);
    setBreakdown(b.data);
    setAlerts(a.data.slice(0, 5));
    setVessels(v.data);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!summary) return <AsciiLoader text="ACQUIRING FLEET TELEMETRY" />;

  const fuelColors = { HFO: "#00BFFF", MDO: "#00E676", MGO: "#FFB000", LNG: "#FF3B30", LPG: "#A855F7", METHANOL: "#F5F5F5" };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="FLEET COMMAND"
        title="Emission Control Overview"
        description="Real-time CO2, SOx, NOx telemetry aggregated across the fleet. Data streams encrypted end-to-end (TLS 1.3 / AES-256-GCM)."
        testId="dashboard-header"
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat testId="stat-vessels" label="Active Vessels" value={summary.vessels} color="text-[#00BFFF]" />
        <Stat testId="stat-co2" label="Total CO2 (Fleet)" value={summary.total_co2_tons.toLocaleString()} unit="tons" color="text-[#00E676]" delta={summary.trend_pct_vs_prev_30d} />
        <Stat testId="stat-fuel" label="Fuel Burn" value={summary.total_fuel_tons.toLocaleString()} unit="tons" />
        <Stat testId="stat-distance" label="Distance Sailed" value={summary.total_distance_nm.toLocaleString()} unit="nm" />
        <Stat testId="stat-voyages" label="Voyages Logged" value={summary.voyages_total} />
        <Stat testId="stat-intensity" label="Carbon Intensity" value={summary.avg_intensity_g_per_tonne_nm.toFixed(2)} unit="g/t·nm" color="text-[#FFB000]" />
        <Stat testId="stat-nox" label="NOx Emissions" value={summary.total_nox_tons.toFixed(1)} unit="tons" />
        <Stat testId="stat-alerts" label="Open Alerts" value={summary.alerts_open} color={summary.alerts_open > 0 ? "text-[#FF3B30]" : "text-[#F5F5F5]"} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel title="CO2 Emissions Trend / 60D" subtitle="tCO2 per day" className="lg:col-span-2" testId="chart-co2-trend">
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={trends}>
              <defs>
                <linearGradient id="co2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#00E676" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="#00E676" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#27272A" vertical={false} />
              <XAxis dataKey="date" {...chartAxis} tickFormatter={(d) => d.slice(5)} />
              <YAxis {...chartAxis} />
              <Tooltip {...chartTip} />
              <Area type="linear" dataKey="co2" stroke="#00E676" strokeWidth={1.5} fill="url(#co2)" />
            </AreaChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Fuel Mix / CO2 Share" subtitle="by fuel type" testId="chart-fuel-share">
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie
                data={breakdown.by_fuel}
                dataKey="co2"
                nameKey="fuel"
                innerRadius={55}
                outerRadius={95}
                stroke="#0A0A0A"
                strokeWidth={2}
              >
                {breakdown.by_fuel.map((e) => (
                  <Cell key={e.fuel} fill={fuelColors[e.fuel] || "#52525B"} />
                ))}
              </Pie>
              <Tooltip {...chartTip} />
            </PieChart>
          </ResponsiveContainer>
          <div className="grid grid-cols-2 gap-1 mt-2">
            {breakdown.by_fuel.map((e) => (
              <div key={e.fuel} className="flex items-center gap-2 text-[10px] font-mono">
                <span className="w-2 h-2" style={{ background: fuelColors[e.fuel] || "#52525B" }} />
                <span className="text-[#A1A1AA]">{e.fuel}</span>
                <span className="ml-auto text-[#F5F5F5]">{e.co2.toLocaleString()}t</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel title="Top Emitters" subtitle="fleet ranking / tCO2" testId="chart-top-emitters" className="lg:col-span-2">
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={breakdown.by_vessel.slice(0, 8)} layout="vertical" margin={{ left: 8 }}>
              <CartesianGrid stroke="#27272A" horizontal={false} />
              <XAxis type="number" {...chartAxis} />
              <YAxis type="category" dataKey="vessel" {...chartAxis} width={140} />
              <Tooltip {...chartTip} />
              <Bar dataKey="co2" fill="#00BFFF" />
            </BarChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Active Alerts" subtitle={`${alerts.length} open`} testId="panel-alerts">
          {alerts.length === 0 ? (
            <div className="text-xs text-[#52525B] uppercase tracking-widest">no alerts</div>
          ) : (
            <div className="space-y-2">
              {alerts.map((a) => (
                <div key={a.id} className="border border-[#27272A] p-2 text-xs" data-testid={`alert-item-${a.id}`}>
                  <div className="flex items-center justify-between">
                    <Badge variant={a.severity === "critical" ? "red" : a.severity === "warning" ? "amber" : "blue"}>{a.severity}</Badge>
                    <span className="text-[10px] text-[#52525B]">{a.category}</span>
                  </div>
                  <div className="text-[#F5F5F5] mt-1.5">{a.message}</div>
                  {a.vessel_name && <div className="text-[10px] text-[#A1A1AA] mt-1 uppercase tracking-widest">{a.vessel_name}</div>}
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Fleet Position Grid" subtitle="live coordinates / status" testId="panel-fleet-grid">
        <table className="w-full text-xs font-mono">
          <thead>
            <tr className="border-b border-[#27272A] text-[10px] uppercase text-[#52525B] tracking-[0.2em]">
              <th className="text-left py-2 px-2">Vessel</th>
              <th className="text-left py-2 px-2">Type</th>
              <th className="text-left py-2 px-2">Flag</th>
              <th className="text-right py-2 px-2">Lat</th>
              <th className="text-right py-2 px-2">Lon</th>
              <th className="text-right py-2 px-2">Speed</th>
              <th className="text-left py-2 px-2">Fuel</th>
              <th className="text-left py-2 px-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {vessels.slice(0, 12).map((v) => (
              <tr key={v.id} className="border-b border-[#27272A]/60 data-row" data-testid={`fleet-row-${v.id}`}>
                <td className="py-2 px-2 text-[#F5F5F5]">{v.name}</td>
                <td className="py-2 px-2 text-[#A1A1AA]">{v.vessel_type}</td>
                <td className="py-2 px-2 text-[#A1A1AA]">{v.flag}</td>
                <td className="py-2 px-2 text-right text-[#00BFFF]">{v.lat.toFixed(3)}</td>
                <td className="py-2 px-2 text-right text-[#00BFFF]">{v.lon.toFixed(3)}</td>
                <td className="py-2 px-2 text-right">{v.speed_knots.toFixed(1)} kn</td>
                <td className="py-2 px-2"><Badge variant="blue">{v.main_fuel}</Badge></td>
                <td className="py-2 px-2">
                  <Badge variant={v.status === "at_sea" ? "green" : v.status === "in_port" ? "blue" : "amber"}>
                    {v.status.replace("_", " ")}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
