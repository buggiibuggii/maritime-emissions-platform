import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Panel, PageHeader, Stat, CiiBadge, AsciiLoader } from "@/components/ui-primitives";
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Cell } from "recharts";

const chartAxis = { stroke: "#52525B", fontSize: 10, fontFamily: "JetBrains Mono" };
const chartTip = { contentStyle: { background: "#0A0A0A", border: "1px solid #27272A", borderRadius: 0, fontFamily: "JetBrains Mono", fontSize: 11 } };

export default function RouteOptimizer() {
  const [vessels, setVessels] = useState([]);
  const [form, setForm] = useState({ vessel_id: "", origin_port: "SGSIN", destination_port: "NLRTM", distance_nm: 8300, cargo_tons: 50000 });
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadVessels = useCallback(async () => {
    const { data } = await api.get("/vessels");
    setVessels(data);
    setForm((prev) => (!prev.vessel_id && data[0] ? { ...prev, vessel_id: data[0].id } : prev));
  }, []);
  useEffect(() => { loadVessels(); }, [loadVessels]);

  const run = async (e) => {
    e?.preventDefault();
    if (!form.vessel_id) return;
    setBusy(true);
    try {
      const { data } = await api.post("/routes/optimize", form);
      setResult(data);
      toast.success(`Optimization complete — potential ${data.savings.pct}% CO2 savings`);
    } catch (err) {
      toast.error("Optimizer failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="VOYAGE.OPTIMIZE"
        title="Speed-Route Optimization"
        description="Simulate speed reduction scenarios against SFOC curves to identify minimum-emission cruise profiles per voyage."
        testId="routes-header"
      />

      <Panel title="Voyage Parameters">
        <form onSubmit={run} className="grid grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <label className="flex flex-col gap-1 col-span-2">
            <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Vessel</span>
            <select data-testid="route-vessel" value={form.vessel_id} onChange={(e) => setForm({ ...form, vessel_id: e.target.value })} className="bg-black border border-[#27272A] px-2 py-2 text-sm focus:border-[#00E676] outline-none">
              {vessels.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Origin</span>
            <input data-testid="route-origin" value={form.origin_port} onChange={(e) => setForm({ ...form, origin_port: e.target.value })} className="bg-black border border-[#27272A] px-2 py-2 text-sm focus:border-[#00E676] outline-none" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Destination</span>
            <input data-testid="route-dest" value={form.destination_port} onChange={(e) => setForm({ ...form, destination_port: e.target.value })} className="bg-black border border-[#27272A] px-2 py-2 text-sm focus:border-[#00E676] outline-none" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Distance (nm)</span>
            <input type="number" data-testid="route-distance" value={form.distance_nm} onChange={(e) => setForm({ ...form, distance_nm: Number(e.target.value) })} className="bg-black border border-[#27272A] px-2 py-2 text-sm focus:border-[#00E676] outline-none" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Cargo (tons)</span>
            <input type="number" data-testid="route-cargo" value={form.cargo_tons} onChange={(e) => setForm({ ...form, cargo_tons: Number(e.target.value) })} className="bg-black border border-[#27272A] px-2 py-2 text-sm focus:border-[#00E676] outline-none" />
          </label>
          <button type="submit" data-testid="btn-optimize" disabled={busy} className="col-span-2 lg:col-span-5 bg-[#00E676] text-black py-3 text-xs uppercase tracking-[0.3em] font-bold hover:bg-[#00c96a] disabled:opacity-50">
            {busy ? "COMPUTING…" : "▸ OPTIMIZE VOYAGE"}
          </button>
        </form>
      </Panel>

      {busy && <AsciiLoader text="SIMULATING SPEED SCENARIOS" />}

      {result && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Stat testId="opt-optimal-speed" label="Optimal Speed" value={result.optimal.speed_knots} unit="kn" color="text-[#00E676]" />
            <Stat testId="opt-savings-co2" label="CO2 Savings" value={result.savings.co2_tons.toFixed(1)} unit="tons" color="text-[#00E676]" />
            <Stat testId="opt-savings-fuel" label="Fuel Savings" value={result.savings.fuel_tons.toFixed(1)} unit="tons" />
            <Stat testId="opt-savings-pct" label="Savings %" value={result.savings.pct} unit="%" color="text-[#00E676]" />
          </div>

          <Panel title="Scenario Comparison" subtitle="CO2 output per speed">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={result.scenarios}>
                <CartesianGrid stroke="#27272A" vertical={false} />
                <XAxis dataKey="speed_knots" {...chartAxis} unit=" kn" />
                <YAxis {...chartAxis} unit="t" />
                <Tooltip {...chartTip} />
                <Bar dataKey="co2_tons">
                  {result.scenarios.map((s) => (
                    <Cell key={s.speed_knots} fill={s.co2_tons === result.optimal.co2_tons ? "#00E676" : "#00BFFF"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Panel>

          <Panel title="Scenario Detail">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-[#27272A] text-[10px] uppercase text-[#52525B] tracking-[0.2em]">
                  <th className="text-right py-2 px-2">Speed (kn)</th>
                  <th className="text-right py-2 px-2">ETA (h)</th>
                  <th className="text-right py-2 px-2">Fuel (t)</th>
                  <th className="text-right py-2 px-2">CO2 (t)</th>
                  <th className="text-center py-2 px-2">CII</th>
                </tr>
              </thead>
              <tbody>
                {result.scenarios.map((s) => (
                  <tr key={s.speed_knots} className={`border-b border-[#27272A]/60 data-row ${s === result.optimal ? "bg-[#0f2013]" : ""}`}>
                    <td className="py-2 px-2 text-right text-[#F5F5F5]">{s.speed_knots}</td>
                    <td className="py-2 px-2 text-right">{s.eta_hours}</td>
                    <td className="py-2 px-2 text-right">{s.fuel_tons}</td>
                    <td className="py-2 px-2 text-right text-[#00E676]">{s.co2_tons}</td>
                    <td className="py-2 px-2 text-center"><CiiBadge rating={s.cii_rating} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel title="Recommendation" testId="opt-recommendation">
            <div className="text-sm text-[#00E676] leading-relaxed">
              ▸ {result.recommendation}
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
