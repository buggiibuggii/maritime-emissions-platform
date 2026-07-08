import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Panel, PageHeader, Badge, AsciiLoader } from "@/components/ui-primitives";

export default function Alerts() {
  const [alerts, setAlerts] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await api.get("/alerts", { params: { only_open: filter === "open" } });
    setAlerts(data);
    setLoading(false);
  }, [filter]);
  useEffect(() => { load(); }, [load]);

  const ack = async (id) => {
    await api.post(`/alerts/${id}/ack`);
    toast.success("Alert acknowledged");
    load();
  };

  const open = alerts.filter((a) => !a.acknowledged).length;
  const critical = alerts.filter((a) => a.severity === "critical" && !a.acknowledged).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="ANOMALY DETECTION"
        title="Fuel Efficiency Alerts"
        description="Statistical anomaly detection on fuel consumption rates, engine load thresholds, and speed deviations across the fleet."
        testId="alerts-header"
        actions={
          <div className="flex gap-2">
            {["all", "open"].map((f) => (
              <button
                key={f}
                data-testid={`filter-${f}`}
                onClick={() => setFilter(f)}
                className={`px-4 py-2 text-xs uppercase tracking-[0.2em] border ${filter === f ? "border-[#00E676] text-[#00E676]" : "border-[#27272A] text-[#A1A1AA] hover:border-[#A1A1AA]"}`}
              >
                {f}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-[#151515] border border-[#27272A] p-5">
          <div className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Total</div>
          <div className="font-display text-4xl font-bold mt-2">{alerts.length}</div>
        </div>
        <div className="bg-[#151515] border border-[#27272A] p-5">
          <div className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Open</div>
          <div className="font-display text-4xl font-bold mt-2 text-[#FFB000]">{open}</div>
        </div>
        <div className="bg-[#151515] border border-[#27272A] p-5">
          <div className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">Critical</div>
          <div className="font-display text-4xl font-bold mt-2 text-[#FF3B30]">{critical}</div>
        </div>
      </div>

      <Panel title="Alert Feed" subtitle={`${alerts.length} events`}>
        {loading ? <AsciiLoader /> : alerts.length === 0 ? (
          <div className="text-xs text-[#52525B] uppercase tracking-widest">no events in window</div>
        ) : (
          <div className="space-y-2">
            {alerts.map((a) => (
              <div key={a.id} className="border border-[#27272A] p-3 flex items-center gap-4 data-row" data-testid={`alert-row-${a.id}`}>
                <Badge variant={a.severity === "critical" ? "red" : a.severity === "warning" ? "amber" : "blue"}>{a.severity}</Badge>
                <div className="flex-1">
                  <div className="text-sm">{a.message}</div>
                  <div className="text-[10px] text-[#52525B] uppercase tracking-widest mt-1">
                    {a.vessel_name || "FLEET"} · {a.category} · {a.created_at.slice(0, 19)}Z
                  </div>
                </div>
                {a.metric != null && (
                  <div className="text-xs text-[#A1A1AA] font-mono">
                    <div>METRIC {a.metric}</div>
                    <div>THRES  {a.threshold}</div>
                  </div>
                )}
                {a.acknowledged ? (
                  <Badge variant="green" testId={`ack-${a.id}`}>ACK</Badge>
                ) : (
                  <button
                    onClick={() => ack(a.id)}
                    data-testid={`btn-ack-${a.id}`}
                    className="px-3 py-1.5 text-[10px] uppercase tracking-[0.2em] border border-[#00E676] text-[#00E676] hover:bg-[#00E676] hover:text-black"
                  >
                    ACK
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
