import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Panel, PageHeader, Badge, CiiBadge, AsciiLoader } from "@/components/ui-primitives";

export default function Voyages() {
  const [voyages, setVoyages] = useState([]);
  const [vessels, setVessels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    vessel_id: "",
    origin_port: "SGSIN",
    destination_port: "NLRTM",
    distance_nm: 8300,
    fuel_type: "HFO",
    fuel_consumed_tons: 500,
    cargo_tons: 30000,
    average_speed_knots: 14,
  });

  const load = useCallback(async () => {
    setLoading(true);
    const [v, s] = await Promise.all([api.get("/voyages"), api.get("/vessels")]);
    setVoyages(v.data);
    setVessels(s.data);
    setForm((f) => (!f.vessel_id && s.data[0] ? { ...f, vessel_id: s.data[0].id } : f));
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post("/voyages", form);
      toast.success(`Voyage logged — ${data.co2_tons} tCO2 emitted (CII ${data.cii_rating})`);
      setShowForm(false);
      load();
    } catch (err) {
      toast.error("Voyage log failed");
    }
  };

  const exportData = async (format) => {
    const url = `${api.defaults.baseURL}/reports/export?format=${format}&kind=voyages`;
    window.open(url, "_blank");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="OPERATIONS LOG"
        title="Voyage Manifests"
        description="Fuel consumption, distance, cargo, and computed emissions per voyage. Automatic CII grading applied per IMO methodology."
        testId="voyages-header"
        actions={
          <div className="flex gap-2">
            <button data-testid="btn-export-csv" onClick={() => exportData("csv")} className="px-3 py-2 text-xs uppercase tracking-[0.2em] border border-[#27272A] text-[#A1A1AA] hover:border-[#00E676] hover:text-[#00E676]">EXPORT CSV</button>
            <button data-testid="btn-export-json" onClick={() => exportData("json")} className="px-3 py-2 text-xs uppercase tracking-[0.2em] border border-[#27272A] text-[#A1A1AA] hover:border-[#00E676] hover:text-[#00E676]">EXPORT JSON</button>
            <button data-testid="btn-add-voyage" onClick={() => setShowForm(!showForm)} className="bg-[#00E676] text-black px-4 py-2 text-xs uppercase tracking-[0.2em] font-bold">+ NEW VOYAGE</button>
          </div>
        }
      />

      {showForm && (
        <Panel title="Log New Voyage" testId="form-add-voyage">
          <form onSubmit={submit} className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1 col-span-2">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Vessel</span>
              <select data-testid="voyage-vessel" value={form.vessel_id} onChange={(e) => setForm({ ...form, vessel_id: e.target.value })} className="bg-black border border-[#27272A] px-2 py-1.5 text-sm focus:border-[#00E676] outline-none">
                {vessels.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Origin Port</span>
              <input data-testid="voyage-origin" value={form.origin_port} onChange={(e) => setForm({ ...form, origin_port: e.target.value })} className="bg-black border border-[#27272A] px-2 py-1.5 text-sm focus:border-[#00E676] outline-none" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Destination</span>
              <input data-testid="voyage-dest" value={form.destination_port} onChange={(e) => setForm({ ...form, destination_port: e.target.value })} className="bg-black border border-[#27272A] px-2 py-1.5 text-sm focus:border-[#00E676] outline-none" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Distance (nm)</span>
              <input type="number" data-testid="voyage-distance" value={form.distance_nm} onChange={(e) => setForm({ ...form, distance_nm: Number(e.target.value) })} className="bg-black border border-[#27272A] px-2 py-1.5 text-sm focus:border-[#00E676] outline-none" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Fuel Type</span>
              <select data-testid="voyage-fuel" value={form.fuel_type} onChange={(e) => setForm({ ...form, fuel_type: e.target.value })} className="bg-black border border-[#27272A] px-2 py-1.5 text-sm focus:border-[#00E676] outline-none">
                {["HFO", "MDO", "MGO", "LNG", "LPG", "METHANOL"].map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Fuel Consumed (tons)</span>
              <input type="number" data-testid="voyage-fuel-tons" value={form.fuel_consumed_tons} onChange={(e) => setForm({ ...form, fuel_consumed_tons: Number(e.target.value) })} className="bg-black border border-[#27272A] px-2 py-1.5 text-sm focus:border-[#00E676] outline-none" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Cargo (tons)</span>
              <input type="number" data-testid="voyage-cargo" value={form.cargo_tons} onChange={(e) => setForm({ ...form, cargo_tons: Number(e.target.value) })} className="bg-black border border-[#27272A] px-2 py-1.5 text-sm focus:border-[#00E676] outline-none" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Avg Speed (knots)</span>
              <input type="number" step="0.1" data-testid="voyage-speed" value={form.average_speed_knots} onChange={(e) => setForm({ ...form, average_speed_knots: Number(e.target.value) })} className="bg-black border border-[#27272A] px-2 py-1.5 text-sm focus:border-[#00E676] outline-none" />
            </label>
            <div className="col-span-2 lg:col-span-4 flex gap-2 justify-end">
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs uppercase tracking-[0.2em] border border-[#27272A] text-[#A1A1AA]">CANCEL</button>
              <button type="submit" data-testid="btn-submit-voyage" className="bg-[#00E676] text-black px-4 py-2 text-xs uppercase tracking-[0.2em] font-bold">COMMIT VOYAGE</button>
            </div>
          </form>
        </Panel>
      )}

      <Panel title="Voyage Ledger" subtitle={`${voyages.length} records`}>
        {loading ? <AsciiLoader /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono min-w-[900px]">
              <thead>
                <tr className="border-b border-[#27272A] text-[10px] uppercase text-[#52525B] tracking-[0.2em]">
                  <th className="text-left py-2 px-2">Departure</th>
                  <th className="text-left py-2 px-2">Vessel</th>
                  <th className="text-left py-2 px-2">Route</th>
                  <th className="text-right py-2 px-2">Distance</th>
                  <th className="text-left py-2 px-2">Fuel</th>
                  <th className="text-right py-2 px-2">Fuel (t)</th>
                  <th className="text-right py-2 px-2">CO2 (t)</th>
                  <th className="text-right py-2 px-2">SOx (t)</th>
                  <th className="text-right py-2 px-2">NOx (t)</th>
                  <th className="text-center py-2 px-2">CII</th>
                </tr>
              </thead>
              <tbody>
                {voyages.map((v) => (
                  <tr key={v.id} className="border-b border-[#27272A]/60 data-row" data-testid={`voyage-row-${v.id}`}>
                    <td className="py-2 px-2 text-[#A1A1AA]">{v.departure.slice(0, 10)}</td>
                    <td className="py-2 px-2 text-[#F5F5F5]">{v.vessel_name}</td>
                    <td className="py-2 px-2 text-[#00BFFF]">{v.origin_port} → {v.destination_port}</td>
                    <td className="py-2 px-2 text-right">{v.distance_nm.toLocaleString()}</td>
                    <td className="py-2 px-2"><Badge variant="blue">{v.fuel_type}</Badge></td>
                    <td className="py-2 px-2 text-right">{v.fuel_consumed_tons.toLocaleString()}</td>
                    <td className="py-2 px-2 text-right text-[#00E676]">{v.co2_tons.toLocaleString()}</td>
                    <td className="py-2 px-2 text-right">{v.sox_tons.toFixed(2)}</td>
                    <td className="py-2 px-2 text-right">{v.nox_tons.toFixed(2)}</td>
                    <td className="py-2 px-2 text-center"><CiiBadge rating={v.cii_rating} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
