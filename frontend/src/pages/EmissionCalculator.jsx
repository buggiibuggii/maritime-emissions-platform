import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Panel, PageHeader, Stat } from "@/components/ui-primitives";

export default function EmissionCalculator() {
  const [fuels, setFuels] = useState([]);
  const [form, setForm] = useState({ fuel_type: "HFO", fuel_consumed_tons: 100, distance_nm: 1000, cargo_tons: 30000 });
  const [result, setResult] = useState(null);

  const loadFuels = useCallback(async () => {
    const { data } = await api.get("/fuels");
    setFuels(data);
  }, []);
  useEffect(() => { loadFuels(); }, [loadFuels]);

  const calc = async (e) => {
    e?.preventDefault();
    try {
      const { data } = await api.post("/emissions/calculate", form);
      setResult(data);
      toast.success("Emission profile computed");
    } catch (err) {
      toast.error("Calculation failed");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="COMPUTE.MODULE"
        title="CO2 Emission Calculator"
        description="Apply standardized IMO / IPCC emission factors to fuel consumption inputs. Instant CO2, SOx, NOx and carbon intensity outputs."
        testId="calc-header"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="Input Parameters" testId="calc-form-panel">
          <form onSubmit={calc} className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Fuel Type</span>
              <select
                data-testid="calc-fuel"
                value={form.fuel_type}
                onChange={(e) => setForm({ ...form, fuel_type: e.target.value })}
                className="bg-black border border-[#27272A] px-2 py-2 text-sm focus:border-[#00E676] outline-none"
              >
                {fuels.map((f) => <option key={f.code} value={f.code}>{f.code} — {f.name} (factor {f.co2})</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Fuel Consumed (tons)</span>
              <input type="number" step="0.1" data-testid="calc-fuel-tons" value={form.fuel_consumed_tons} onChange={(e) => setForm({ ...form, fuel_consumed_tons: Number(e.target.value) })} className="bg-black border border-[#27272A] px-2 py-2 text-sm focus:border-[#00E676] outline-none" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Distance (nm)</span>
              <input type="number" data-testid="calc-distance" value={form.distance_nm} onChange={(e) => setForm({ ...form, distance_nm: Number(e.target.value) })} className="bg-black border border-[#27272A] px-2 py-2 text-sm focus:border-[#00E676] outline-none" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Cargo Payload (tons)</span>
              <input type="number" data-testid="calc-cargo" value={form.cargo_tons} onChange={(e) => setForm({ ...form, cargo_tons: Number(e.target.value) })} className="bg-black border border-[#27272A] px-2 py-2 text-sm focus:border-[#00E676] outline-none" />
            </label>
            <button
              type="submit"
              data-testid="btn-calc"
              className="w-full bg-[#00E676] text-black py-3 text-xs uppercase tracking-[0.3em] font-bold hover:bg-[#00c96a] transition-colors"
            >
              ▸ RUN COMPUTATION
            </button>
          </form>
        </Panel>

        <Panel title="Emission Factor Reference" subtitle="tCO2 per tonne of fuel (WTW)" testId="fuel-table">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="border-b border-[#27272A] text-[10px] uppercase text-[#52525B] tracking-[0.2em]">
                <th className="text-left py-2">Code</th>
                <th className="text-left py-2">Name</th>
                <th className="text-right py-2">CO2</th>
                <th className="text-right py-2">SOx</th>
                <th className="text-right py-2">NOx</th>
              </tr>
            </thead>
            <tbody>
              {fuels.map((f) => (
                <tr key={f.code} className="border-b border-[#27272A]/50 data-row">
                  <td className="py-2 text-[#00BFFF]">{f.code}</td>
                  <td className="py-2 text-[#A1A1AA]">{f.name}</td>
                  <td className="py-2 text-right text-[#00E676]">{f.co2}</td>
                  <td className="py-2 text-right">{f.sox}</td>
                  <td className="py-2 text-right">{f.nox}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>

      {result && (
        <div className="space-y-4" data-testid="calc-result">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Stat testId="result-co2" label="CO2 Output" value={result.co2_tons.toLocaleString()} unit="tons" color="text-[#00E676]" />
            <Stat testId="result-sox" label="SOx Output" value={result.sox_tons.toFixed(3)} unit="tons" color="text-[#FFB000]" />
            <Stat testId="result-nox" label="NOx Output" value={result.nox_tons.toFixed(3)} unit="tons" color="text-[#FF3B30]" />
            <Stat testId="result-energy" label="Energy Content" value={result.energy_gj.toLocaleString()} unit="GJ" color="text-[#00BFFF]" />
          </div>
          <Panel title="Contextual Equivalence" subtitle="cross-sector comparison">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="border border-[#27272A] p-4">
                <div className="text-[10px] uppercase tracking-widest text-[#52525B]">Equivalent Passenger Cars / Year</div>
                <div className="font-display text-3xl mt-2 text-[#F5F5F5]">{result.equivalent_cars_year.toLocaleString()}</div>
              </div>
              <div className="border border-[#27272A] p-4">
                <div className="text-[10px] uppercase tracking-widest text-[#52525B]">Equivalent LHR ↔ JFK Flights</div>
                <div className="font-display text-3xl mt-2 text-[#F5F5F5]">{result.equivalent_flights_lhr_jfk.toLocaleString()}</div>
              </div>
              <div className="border border-[#27272A] p-4">
                <div className="text-[10px] uppercase tracking-widest text-[#52525B]">Intensity (g/t·nm)</div>
                <div className="font-display text-3xl mt-2 text-[#00E676]">
                  {result.intensity_g_per_tonne_nm ? result.intensity_g_per_tonne_nm.toFixed(2) : "—"}
                </div>
              </div>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
