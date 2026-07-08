import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Panel, PageHeader, Stat, AsciiLoader } from "@/components/ui-primitives";
import { ComposedChart, Line, Area, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, ReferenceLine } from "recharts";

const chartAxis = { stroke: "#52525B", fontSize: 10, fontFamily: "JetBrains Mono" };
const chartTip = {
  contentStyle: { background: "#0A0A0A", border: "1px solid #27272A", borderRadius: 0, fontFamily: "JetBrains Mono", fontSize: 11 },
};
const NOW_LABEL = { value: "NOW", fill: "#FFB000", fontSize: 10, position: "top" };

export default function Predictions() {
  const [pred, setPred] = useState(null);
  const [horizon, setHorizon] = useState(30);

  const load = useCallback(async () => {
    setPred(null);
    const { data } = await api.get("/predictions/emissions", { params: { horizon_days: horizon } });
    setPred(data);
  }, [horizon]);
  useEffect(() => { load(); }, [load]);

  if (!pred) return <AsciiLoader text="TRAINING REGRESSION MODEL" />;

  const combined = [
    ...pred.history.map((h) => ({ date: h.date, actual: h.co2, predicted: null, upper: null, lower: null })),
    ...pred.predictions.map((p) => ({ date: p.date, actual: null, predicted: p.predicted_co2, upper: p.upper, lower: p.lower })),
  ];
  const totalPredicted = pred.predictions.reduce((s, p) => s + p.predicted_co2, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="ML.FORECAST"
        title="Emission Trajectory Forecast"
        description="Ordinary Least Squares linear regression trained on 90-day historical fleet emissions. Confidence band ±12%."
        testId="predictions-header"
        actions={
          <div className="flex gap-2">
            {[7, 14, 30, 60].map((d) => (
              <button
                key={d}
                data-testid={`horizon-${d}`}
                onClick={() => setHorizon(d)}
                className={`px-3 py-2 text-xs uppercase tracking-[0.2em] border ${horizon === d ? "border-[#00E676] text-[#00E676]" : "border-[#27272A] text-[#A1A1AA]"}`}
              >
                {d}D
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat testId="pred-model" label="Model" value="OLS" color="text-[#00BFFF]" />
        <Stat testId="pred-r2" label="R² Fit" value={pred.r_squared.toFixed(3)} color={pred.r_squared > 0.5 ? "text-[#00E676]" : "text-[#FFB000]"} />
        <Stat testId="pred-slope" label="Slope tCO2/day" value={pred.slope_tCO2_per_day.toFixed(3)} />
        <Stat testId="pred-total" label={`Predicted CO2 ${horizon}D`} value={totalPredicted.toFixed(0)} unit="tons" color="text-[#00E676]" />
      </div>

      <Panel title="Historical + Forecast" subtitle="tCO2/day">
        <ResponsiveContainer width="100%" height={380}>
          <ComposedChart data={combined}>
            <CartesianGrid stroke="#27272A" vertical={false} />
            <XAxis dataKey="date" {...chartAxis} tickFormatter={(d) => d.slice(5)} />
            <YAxis {...chartAxis} />
            <Tooltip {...chartTip} />
            <Area type="linear" dataKey="upper" stroke="none" fill="#00E676" fillOpacity={0.08} />
            <Area type="linear" dataKey="lower" stroke="none" fill="#0A0A0A" fillOpacity={1} />
            <Line type="linear" dataKey="actual" stroke="#00BFFF" strokeWidth={1.5} dot={false} name="Historical" />
            <Line type="linear" dataKey="predicted" stroke="#00E676" strokeWidth={1.5} strokeDasharray="4 3" dot={false} name="Predicted" />
            <ReferenceLine x={pred.history[pred.history.length - 1]?.date} stroke="#FFB000" strokeDasharray="2 2" label={NOW_LABEL} />
          </ComposedChart>
        </ResponsiveContainer>
      </Panel>

      <Panel title="Prediction Table" subtitle={`next ${horizon} days`}>
        <div className="overflow-x-auto max-h-[400px]">
          <table className="w-full text-xs font-mono">
            <thead className="sticky top-0 bg-[#151515]">
              <tr className="border-b border-[#27272A] text-[10px] uppercase text-[#52525B] tracking-[0.2em]">
                <th className="text-left py-2 px-2">Date</th>
                <th className="text-right py-2 px-2">Predicted (t)</th>
                <th className="text-right py-2 px-2">Lower CI</th>
                <th className="text-right py-2 px-2">Upper CI</th>
              </tr>
            </thead>
            <tbody>
              {pred.predictions.map((p) => (
                <tr key={p.date} className="border-b border-[#27272A]/60">
                  <td className="py-1.5 px-2 text-[#A1A1AA]">{p.date}</td>
                  <td className="py-1.5 px-2 text-right text-[#00E676]">{p.predicted_co2.toFixed(1)}</td>
                  <td className="py-1.5 px-2 text-right text-[#52525B]">{p.lower.toFixed(1)}</td>
                  <td className="py-1.5 px-2 text-right text-[#52525B]">{p.upper.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
