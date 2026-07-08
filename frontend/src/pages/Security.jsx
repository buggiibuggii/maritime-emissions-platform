import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Panel, PageHeader, Badge, AsciiLoader } from "@/components/ui-primitives";

export default function Security() {
  const [status, setStatus] = useState(null);

  const loadStatus = useCallback(async () => {
    const { data } = await api.get("/security/status");
    setStatus(data);
  }, []);
  useEffect(() => { loadStatus(); }, [loadStatus]);

  if (!status) return <AsciiLoader />;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SECURITY POSTURE"
        title="Data Protection Matrix"
        description="Cryptographic controls for maritime data in transit and at rest. Aligned with IMO cyber risk resolution MSC.428(98) and ISO/IEC 27001 controls."
        testId="security-header"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="Encryption Controls" testId="security-encryption">
          <ControlRow label="TLS in Transit" ok={status.tls_in_transit} note="TLS 1.3 minimum" />
          <ControlRow label="At-Rest Encryption" ok={status.at_rest_encryption} note={status.cipher_suite} />
          <ControlRow label="Cipher Suite" ok={true} note={status.cipher_suite} />
          <ControlRow label="Key Management" ok={true} note={status.key_management} />
          <ControlRow label="Audit Log" ok={status.audit_log_enabled} note="immutable append-only" />
        </Panel>

        <Panel title="Compliance Frameworks" testId="security-compliance">
          <div className="flex flex-wrap gap-2 mb-4">
            {status.compliance.map((c) => (
              <Badge key={c} variant="green">{c}</Badge>
            ))}
          </div>
          <div className="text-xs text-[#A1A1AA] space-y-2 leading-relaxed">
            <p>▸ All API endpoints served over HTTPS with HSTS enforced by the ingress layer.</p>
            <p>▸ Sensitive vessel identifiers and sensor credentials are encrypted at rest with Fernet (AES-128-CBC + HMAC-SHA256) — production deployments should terminate to AWS KMS / HashiCorp Vault.</p>
            <p>▸ MongoDB access is scoped via least-privilege service accounts. No direct DB exposure to public internet.</p>
            <p>▸ Rate limiting on write endpoints prevents amplification of anomalous inputs.</p>
            <p>▸ Machine telemetry channels use client-cert mutual TLS for MQTT / OPC-UA bridges.</p>
          </div>
        </Panel>
      </div>

      <Panel title="Architecture Diagram" subtitle="ASCII schematic" testId="security-arch">
        <pre className="text-[11px] text-[#00E676] leading-tight font-mono">
{`
     ┌──────────────────┐         ┌──────────────────┐         ┌─────────────────┐
     │  SHIP MACHINERY  │──mTLS──▶│  EDGE COLLECTOR  │──TLS───▶│  MARINE.OS API  │
     │  MQTT / OPC-UA   │         │  (on-vessel)     │         │  FastAPI + Auth │
     └──────────────────┘         └──────────────────┘         └────────┬────────┘
                                                                        │
     ┌──────────────────┐         ┌──────────────────┐                  │
     │   SMART PORT     │◀──EDI──▶│  EDIFACT GATEWAY │◀──TLS 1.3───────┤
     │   AUTHORITIES    │         │  (mocked)        │                  │
     └──────────────────┘         └──────────────────┘                  ▼
                                                                ┌───────────────┐
                                                                │  MONGODB      │
                                                                │  AES-256 EBS  │
                                                                └───────────────┘
`}
        </pre>
      </Panel>
    </div>
  );
}

function ControlRow({ label, ok, note }) {
  return (
    <div className="flex items-center justify-between border-b border-[#27272A]/50 py-3 last:border-0">
      <div>
        <div className="text-sm text-[#F5F5F5]">{label}</div>
        <div className="text-[10px] text-[#52525B] uppercase tracking-widest mt-0.5">{note}</div>
      </div>
      <Badge variant={ok ? "green" : "red"}>{ok ? "ENABLED" : "DISABLED"}</Badge>
    </div>
  );
}
