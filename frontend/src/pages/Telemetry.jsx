import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Panel, PageHeader, Badge, AsciiLoader } from "@/components/ui-primitives";
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from "recharts";

const chartAxis = { stroke: "#52525B", fontSize: 10, fontFamily: "JetBrains Mono" };
const chartTip = { contentStyle: { background: "#0A0A0A", border: "1px solid #27272A", borderRadius: 0, fontFamily: "JetBrains Mono", fontSize: 11 } };

export default function Telemetry() {
  const [readings, setReadings] = useState([]);
  const [selected, setSelected] = useState(null);
  const [series, setSeries] = useState([]);
  const seriesRef = useRef([]);

  const load = useCallback(async () => {
    const { data } = await api.get("/telemetry/live");
    setReadings(data.readings);
    setSelected((prev) => prev || data.readings[0]?.vessel_id || null);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!selected) return;
    const cur = readings.find((r) => r.vessel_id === selected);
    if (cur) {
      const next = [...seriesRef.current, {
        t: new Date(cur.timestamp).toLocaleTimeString().slice(0, 8),
        co2: cur.co2_flow_tph,
        rpm: cur.engine_rpm,
        load: cur.engine_load_pct,
        egt: cur.exhaust_gas_temp_c,
      }].slice(-30);
      seriesRef.current = next;
      setSeries(next);
    }
  }, [readings, selected]);

  const current = readings.find((r) => r.vessel_id === selected);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="LIVE.SENSORS"
        title="Ship Machinery Telemetry"
        description="Real-time sensor stream from vessel main engines: RPM, load, exhaust temperatures, fuel flow, torque. Ingested via encrypted MQTT/OPC-UA."
        testId="telemetry-header"
        actions={<Badge variant="green"><span className="pulse-dot inline-block w-1.5 h-1.5 bg-[#00E676] mr-1 rounded-full" />STREAMING</Badge>}
      />

      <Panel title="Fleet Sensor Feed" subtitle="polling @ 3s">
        {!readings.length ? <AsciiLoader /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono min-w-[900px]">
              <thead>
                <tr className="border-b border-[#27272A] text-[10px] uppercase text-[#52525B] tracking-[0.2em]">
                  <th className="text-left py-2 px-2">Vessel</th>
                  <th className="text-right py-2 px-2">RPM</th>
                  <th className="text-right py-2 px-2">Load %</th>
                  <th className="text-right py-2 px-2">EGT °C</th>
                  <th className="text-right py-2 px-2">SFOC</th>
                  <th className="text-right py-2 px-2">Fuel Flow t/h</th>
                  <th className="text-right py-2 px-2">CO2 Flow t/h</th>
                  <th className="text-right py-2 px-2">Vibration</th>
                  <th className="text-right py-2 px-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {readings.map((r) => (
                  <tr key={r.vessel_id} className={`border-b border-[#27272A]/60 data-row cursor-pointer ${r.vessel_id === selected ? "bg-[#0f2013]" : ""}`} onClick={() => setSelected(r.vessel_id)} data-testid={`telemetry-row-${r.vessel_id}`}>
                    <td className="py-2 px-2 text-[#F5F5F5]">{r.vessel_name}</td>
                    <td className="py-2 px-2 text-right">{r.engine_rpm}</td>
                    <td className="py-2 px-2 text-right">
                      <span className={r.engine_load_pct > 85 ? "text-[#FF3B30]" : r.engine_load_pct > 70 ? "text-[#FFB000]" : "text-[#00E676]"}>
                        {r.engine_load_pct}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-right">{r.exhaust_gas_temp_c}</td>
                    <td className="py-2 px-2 text-right">{r.sfoc_g_per_kwh}</td>
                    <td className="py-2 px-2 text-right text-[#00BFFF]">{r.fuel_flow_tph}</td>
                    <td className="py-2 px-2 text-right text-[#00E676]">{r.co2_flow_tph}</td>
                    <td className="py-2 px-2 text-right">{r.vibration_mm_s}</td>
                    <td className="py-2 px-2 text-right">
                      <span className="text-[10px] uppercase tracking-widest text-[#A1A1AA]">◉ INSPECT</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {current && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Panel title={`${current.vessel_name} · CO2 Flow`} subtitle="tCO2/hour · rolling 30 samples">
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={series}>
                <CartesianGrid stroke="#27272A" vertical={false} />
                <XAxis dataKey="t" {...chartAxis} />
                <YAxis {...chartAxis} />
                <Tooltip {...chartTip} />
                <Line type="linear" dataKey="co2" stroke="#00E676" strokeWidth={1.5} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </Panel>
          <Panel title={`${current.vessel_name} · Engine Load %`} subtitle="live">
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={series}>
                <CartesianGrid stroke="#27272A" vertical={false} />
                <XAxis dataKey="t" {...chartAxis} />
                <YAxis {...chartAxis} domain={[0, 100]} />
                <Tooltip {...chartTip} />
                <Line type="linear" dataKey="load" stroke="#FFB000" strokeWidth={1.5} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </Panel>
        </div>
      )}

      {current && (
        <Panel title="Sensor Snapshot" subtitle="raw payload">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs font-mono">
            {Object.entries({
              "Engine RPM": current.engine_rpm,
              "Load %": current.engine_load_pct,
              "EGT °C": current.exhaust_gas_temp_c,
              "SFOC g/kWh": current.sfoc_g_per_kwh,
              "Fuel Flow t/h": current.fuel_flow_tph,
              "CO2 Flow t/h": current.co2_flow_tph,
              "Shaft Torque kNm": current.shaft_torque_knm,
              "Cooling °C": current.cooling_temp_c,
              "Vibration mm/s": current.vibration_mm_s,
              "Lube Oil bar": current.lube_oil_pressure_bar,
              "Latitude": current.position.lat.toFixed(3),
              "Longitude": current.position.lon.toFixed(3),
            }).map(([k, v]) => (
              <div key={k} className="border border-[#27272A] p-2">
                <div className="text-[10px] uppercase tracking-widest text-[#52525B]">{k}</div>
                <div className="text-sm text-[#F5F5F5] mt-0.5">{v}</div>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
