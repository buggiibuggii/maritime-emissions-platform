import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Panel, PageHeader, Badge, AsciiLoader } from "@/components/ui-primitives";

const fields = [
  { key: "name", label: "Name", required: true },
  { key: "imo", label: "IMO", required: true },
  { key: "vessel_type", label: "Type", required: true, options: ["Bulk Carrier", "Container Ship", "Tanker", "LNG Carrier", "Ro-Ro", "General Cargo", "Cruise"] },
  { key: "flag", label: "Flag", required: false },
  { key: "year_built", label: "Year Built", type: "number" },
  { key: "dwt", label: "DWT (tons)", type: "number" },
  { key: "engine_power_kw", label: "Engine Power (kW)", type: "number" },
  { key: "main_fuel", label: "Main Fuel", options: ["HFO", "MDO", "MGO", "LNG", "LPG", "METHANOL"] },
];

export default function Fleet() {
  const [vessels, setVessels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", imo: "", vessel_type: "Container Ship", flag: "PANAMA", year_built: 2020, dwt: 50000, engine_power_kw: 15000, main_fuel: "HFO" });

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await api.get("/vessels");
    setVessels(data);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/vessels", form);
      toast.success(`Vessel ${form.name} registered`);
      setShowForm(false);
      setForm({ ...form, name: "", imo: "" });
      load();
    } catch (err) {
      toast.error("Registration failed");
    }
  };

  const del = async (id, name) => {
    if (!window.confirm(`Delete vessel ${name}?`)) return;
    await api.delete(`/vessels/${id}`);
    toast.success("Vessel removed");
    load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="ASSET REGISTRY"
        title="Fleet Manifest"
        description="Registered commercial vessels with IMO identifiers, engine specifications, and current operational status."
        testId="fleet-header"
        actions={
          <button
            data-testid="btn-add-vessel"
            onClick={() => setShowForm(!showForm)}
            className="bg-[#00E676] text-black px-4 py-2 text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#00c96a] transition-colors"
          >
            + REGISTER VESSEL
          </button>
        }
      />

      {showForm && (
        <Panel title="Register New Vessel" testId="form-add-vessel">
          <form onSubmit={submit} className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {fields.map((f) => (
              <label key={f.key} className="flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">{f.label}{f.required && "*"}</span>
                {f.options ? (
                  <select
                    data-testid={`form-${f.key}`}
                    value={form[f.key]}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    className="bg-black border border-[#27272A] px-2 py-1.5 text-sm focus:border-[#00E676] outline-none"
                  >
                    {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <input
                    data-testid={`form-${f.key}`}
                    type={f.type || "text"}
                    required={f.required}
                    value={form[f.key]}
                    onChange={(e) => setForm({ ...form, [f.key]: f.type === "number" ? Number(e.target.value) : e.target.value })}
                    className="bg-black border border-[#27272A] px-2 py-1.5 text-sm focus:border-[#00E676] outline-none"
                  />
                )}
              </label>
            ))}
            <div className="col-span-2 lg:col-span-4 flex gap-2 justify-end">
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs uppercase tracking-[0.2em] border border-[#27272A] text-[#A1A1AA] hover:text-white">CANCEL</button>
              <button type="submit" data-testid="btn-submit-vessel" className="bg-[#00E676] text-black px-4 py-2 text-xs uppercase tracking-[0.2em] font-bold">COMMIT</button>
            </div>
          </form>
        </Panel>
      )}

      <Panel title="Fleet Roster" subtitle={`${vessels.length} vessels`}>
        {loading ? <AsciiLoader /> : (
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="border-b border-[#27272A] text-[10px] uppercase text-[#52525B] tracking-[0.2em]">
                <th className="text-left py-2 px-2">Name</th>
                <th className="text-left py-2 px-2">IMO</th>
                <th className="text-left py-2 px-2">Type</th>
                <th className="text-left py-2 px-2">Flag</th>
                <th className="text-right py-2 px-2">Year</th>
                <th className="text-right py-2 px-2">DWT</th>
                <th className="text-right py-2 px-2">Power (kW)</th>
                <th className="text-left py-2 px-2">Fuel</th>
                <th className="text-left py-2 px-2">Status</th>
                <th className="text-right py-2 px-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {vessels.map((v) => (
                <tr key={v.id} className="border-b border-[#27272A]/60 data-row" data-testid={`vessel-row-${v.id}`}>
                  <td className="py-2 px-2 text-[#F5F5F5]">{v.name}</td>
                  <td className="py-2 px-2 text-[#00BFFF]">{v.imo}</td>
                  <td className="py-2 px-2 text-[#A1A1AA]">{v.vessel_type}</td>
                  <td className="py-2 px-2 text-[#A1A1AA]">{v.flag}</td>
                  <td className="py-2 px-2 text-right">{v.year_built}</td>
                  <td className="py-2 px-2 text-right">{v.dwt.toLocaleString()}</td>
                  <td className="py-2 px-2 text-right">{v.engine_power_kw.toLocaleString()}</td>
                  <td className="py-2 px-2"><Badge variant="blue">{v.main_fuel}</Badge></td>
                  <td className="py-2 px-2">
                    <Badge variant={v.status === "at_sea" ? "green" : v.status === "in_port" ? "blue" : "amber"}>
                      {v.status.replace("_", " ")}
                    </Badge>
                  </td>
                  <td className="py-2 px-2 text-right">
                    <button
                      onClick={() => del(v.id, v.name)}
                      data-testid={`btn-delete-${v.id}`}
                      className="text-[10px] text-[#FF3B30] hover:underline uppercase tracking-widest"
                    >
                      DELETE
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}
