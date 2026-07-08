import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Panel, PageHeader, Badge, AsciiLoader } from "@/components/ui-primitives";

export default function Ports() {
  const [ports, setPorts] = useState([]);
  const [busy, setBusy] = useState(null);
  const [manifest, setManifest] = useState(null);

  const load = useCallback(async () => {
    const { data } = await api.get("/ports");
    setPorts(data);
  }, []);
  useEffect(() => { load(); }, [load]);

  const handshake = async (port) => {
    setBusy(port.id);
    setManifest(null);
    try {
      const { data } = await api.post(`/ports/${port.id}/handshake`);
      setManifest(data);
      toast.success(`EDI handshake OK — ${data.handshake_id}`);
      load();
    } catch (e) {
      toast.error("EDI handshake failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="EDI.SMARTPORT"
        title="Smart Port Interconnect"
        description="Electronic data interchange with port authority systems (UN/EDIFACT protocol). Encrypted TLS 1.3 channels for manifest exchange."
        testId="ports-header"
      />

      {!ports.length ? <AsciiLoader /> : (
        <>
          <Panel title="Port Node Registry" subtitle={`${ports.length} connected endpoints`}>
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-[#27272A] text-[10px] uppercase text-[#52525B] tracking-[0.2em]">
                  <th className="text-left py-2 px-2">Port</th>
                  <th className="text-left py-2 px-2">UNLOCODE</th>
                  <th className="text-left py-2 px-2">Country</th>
                  <th className="text-left py-2 px-2">EDI Endpoint</th>
                  <th className="text-center py-2 px-2">Status</th>
                  <th className="text-left py-2 px-2">Last Handshake</th>
                  <th className="text-right py-2 px-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {ports.map((p) => (
                  <tr key={p.id} className="border-b border-[#27272A]/60 data-row" data-testid={`port-row-${p.unlocode}`}>
                    <td className="py-2 px-2 text-[#F5F5F5]">{p.name}</td>
                    <td className="py-2 px-2 text-[#00BFFF]">{p.unlocode}</td>
                    <td className="py-2 px-2 text-[#A1A1AA]">{p.country}</td>
                    <td className="py-2 px-2 text-[#52525B]">{p.edi_endpoint}</td>
                    <td className="py-2 px-2 text-center">
                      <Badge variant={p.edi_status === "online" ? "green" : p.edi_status === "degraded" ? "amber" : "red"}>
                        {p.edi_status}
                      </Badge>
                    </td>
                    <td className="py-2 px-2 text-[#52525B]">{p.last_handshake.slice(0, 19)}Z</td>
                    <td className="py-2 px-2 text-right">
                      <button
                        onClick={() => handshake(p)}
                        disabled={busy === p.id}
                        data-testid={`btn-handshake-${p.unlocode}`}
                        className="px-3 py-1.5 text-[10px] uppercase tracking-[0.2em] border border-[#00E676] text-[#00E676] hover:bg-[#00E676] hover:text-black disabled:opacity-50"
                      >
                        {busy === p.id ? "…" : "▸ HANDSHAKE"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          {manifest && (
            <Panel title="EDI Response" subtitle={manifest.handshake_id} testId="edi-response">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                <Info label="Port" value={manifest.port} />
                <Info label="Protocol" value={manifest.protocol} />
                <Info label="Cipher" value={manifest.cipher} />
                <Info label="Status" value={manifest.status.toUpperCase()} color="text-[#00E676]" />
                <Info label="Arrivals 24h" value={manifest.manifest_summary.arrivals_next_24h} />
                <Info label="Departures 24h" value={manifest.manifest_summary.departures_next_24h} />
                <Info label="Berth Free %" value={`${manifest.manifest_summary.berth_availability_pct}%`} />
                <Info label="Timestamp" value={manifest.timestamp.slice(0, 19) + "Z"} />
              </div>
              <pre className="bg-black border border-[#27272A] p-3 text-[10px] text-[#00E676] overflow-x-auto">
{JSON.stringify(manifest, null, 2)}
              </pre>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}

function Info({ label, value, color = "text-[#F5F5F5]" }) {
  return (
    <div className="border border-[#27272A] p-3">
      <div className="text-[10px] uppercase tracking-widest text-[#52525B]">{label}</div>
      <div className={`text-sm mt-1 font-mono ${color}`}>{value}</div>
    </div>
  );
}
