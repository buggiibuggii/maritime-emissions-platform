import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Panel, PageHeader, Stat, CiiBadge, Badge, AsciiLoader } from "@/components/ui-primitives";

export default function Compliance() {
  const [report, setReport] = useState(null);
  const [framework, setFramework] = useState("IMO_CII");

  const load = useCallback(async () => {
    setReport(null);
    const { data } = await api.get("/reports/compliance", { params: { framework, year: 2026 } });
    setReport(data);
  }, [framework]);
  useEffect(() => { load(); }, [load]);

  const exportCsv = () => {
    window.open(`${api.defaults.baseURL}/reports/export?format=csv&kind=compliance`, "_blank");
  };

  if (!report) return <AsciiLoader text="COMPILING REGULATORY DATA" />;

  const nonCompliant = report.rows.filter((r) => !r.compliant).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="REGULATORY OUTPUT"
        title={framework === "IMO_CII" ? "IMO CII Compliance" : "EU MRV Report"}
        description="Automated fleet-wide compliance report per IMO Carbon Intensity Indicator and EU Monitoring, Reporting, Verification directives."
        testId="compliance-header"
        actions={
          <div className="flex gap-2">
            <select
              data-testid="framework-select"
              value={framework}
              onChange={(e) => setFramework(e.target.value)}
              className="bg-black border border-[#27272A] px-3 py-2 text-xs uppercase tracking-[0.2em]"
            >
              <option value="IMO_CII">IMO CII</option>
              <option value="EU_MRV">EU MRV</option>
            </select>
            <button
              onClick={exportCsv}
              data-testid="btn-export-compliance"
              className="bg-[#00E676] text-black px-4 py-2 text-xs uppercase tracking-[0.2em] font-bold"
            >
              EXPORT CSV
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat testId="compliance-fleet-size" label="Fleet Size" value={report.fleet_size} />
        <Stat testId="compliance-compliant" label="Compliant Vessels" value={report.compliant_count} color="text-[#00E676]" />
        <Stat testId="compliance-non" label="Non-Compliant" value={nonCompliant} color={nonCompliant > 0 ? "text-[#FF3B30]" : "text-[#F5F5F5]"} />
        <Stat testId="compliance-year" label="Reporting Year" value={report.year} />
      </div>

      <Panel title="Vessel-Level Compliance Matrix" subtitle={`Generated ${report.generated_at.slice(0, 19)}Z`} testId="compliance-table">
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono min-w-[900px]">
            <thead>
              <tr className="border-b border-[#27272A] text-[10px] uppercase text-[#52525B] tracking-[0.2em]">
                <th className="text-left py-2 px-2">Vessel</th>
                <th className="text-left py-2 px-2">IMO</th>
                <th className="text-left py-2 px-2">Flag</th>
                <th className="text-left py-2 px-2">Type</th>
                <th className="text-right py-2 px-2">Voyages</th>
                <th className="text-right py-2 px-2">Distance (nm)</th>
                <th className="text-right py-2 px-2">Fuel (t)</th>
                <th className="text-right py-2 px-2">CO2 (t)</th>
                <th className="text-right py-2 px-2">AER (g/dwt·nm)</th>
                <th className="text-center py-2 px-2">CII</th>
                <th className="text-center py-2 px-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((r) => (
                <tr key={r.imo} className="border-b border-[#27272A]/60 data-row" data-testid={`compliance-row-${r.imo}`}>
                  <td className="py-2 px-2 text-[#F5F5F5]">{r.vessel_name}</td>
                  <td className="py-2 px-2 text-[#00BFFF]">{r.imo}</td>
                  <td className="py-2 px-2 text-[#A1A1AA]">{r.flag}</td>
                  <td className="py-2 px-2 text-[#A1A1AA]">{r.type}</td>
                  <td className="py-2 px-2 text-right">{r.voyages}</td>
                  <td className="py-2 px-2 text-right">{r.total_distance_nm.toLocaleString()}</td>
                  <td className="py-2 px-2 text-right">{r.total_fuel_tons.toLocaleString()}</td>
                  <td className="py-2 px-2 text-right text-[#00E676]">{r.total_co2_tons.toLocaleString()}</td>
                  <td className="py-2 px-2 text-right">{r.aer_g_per_dwt_nm}</td>
                  <td className="py-2 px-2 text-center"><CiiBadge rating={r.cii_rating} /></td>
                  <td className="py-2 px-2 text-center">
                    <Badge variant={r.compliant ? "green" : "red"}>
                      {r.compliant ? "PASS" : "FAIL"}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
