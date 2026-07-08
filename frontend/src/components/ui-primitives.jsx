export function PageHeader({ eyebrow, title, description, actions, testId }) {
  return (
    <div className="flex items-start justify-between mb-8" data-testid={testId}>
      <div>
        {eyebrow && (
          <div className="text-[10px] text-[#00E676] tracking-[0.3em] uppercase mb-2">
            {eyebrow}
          </div>
        )}
        <h1 className="font-display text-5xl font-bold uppercase leading-none">
          {title}
        </h1>
        {description && (
          <p className="text-sm text-[#A1A1AA] mt-3 max-w-2xl">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, subtitle, children, className = "", actions, testId }) {
  return (
    <div
      className={`bg-[#151515] border border-[#27272A] ${className}`}
      data-testid={testId}
    >
      {(title || actions) && (
        <div className="flex items-center justify-between border-b border-[#27272A] px-4 py-2.5">
          <div>
            {title && (
              <div className="text-[10px] uppercase tracking-[0.25em] text-[#A1A1AA] font-medium">
                {title}
              </div>
            )}
            {subtitle && (
              <div className="text-[10px] text-[#52525B] mt-0.5 uppercase tracking-[0.2em]">
                {subtitle}
              </div>
            )}
          </div>
          {actions}
        </div>
      )}
      <div className="p-4">{children}</div>
    </div>
  );
}

function deltaColor(delta) {
  if (delta > 0) return "text-[#FF3B30]";
  if (delta < 0) return "text-[#00E676]";
  return "text-[#A1A1AA]";
}
function deltaGlyph(delta) {
  if (delta > 0) return "▲";
  if (delta < 0) return "▼";
  return "◆";
}

export function Stat({ label, value, unit, color = "text-[#F5F5F5]", delta, testId }) {
  return (
    <div className="bg-[#151515] border border-[#27272A] p-5 relative" data-testid={testId}>
      <div className="text-[10px] uppercase tracking-[0.25em] text-[#52525B]">{label}</div>
      <div className={`font-display text-4xl font-bold mt-2 ${color}`}>
        {value}
        {unit && <span className="text-sm text-[#A1A1AA] ml-2 font-mono tracking-normal">{unit}</span>}
      </div>
      {typeof delta === "number" && (
        <div className={`text-xs mt-2 font-mono ${deltaColor(delta)}`}>
          {deltaGlyph(delta)} {Math.abs(delta).toFixed(2)}% vs prev period
        </div>
      )}
    </div>
  );
}

export function Badge({ children, variant = "default", testId }) {
  const styles = {
    default: "border-[#27272A] text-[#A1A1AA]",
    green: "border-[#00E676] text-[#00E676]",
    amber: "border-[#FFB000] text-[#FFB000]",
    red: "border-[#FF3B30] text-[#FF3B30]",
    blue: "border-[#00BFFF] text-[#00BFFF]",
  };
  return (
    <span
      data-testid={testId}
      className={`inline-block px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] border ${styles[variant]}`}
    >
      {children}
    </span>
  );
}

export function CiiBadge({ rating }) {
  const map = {
    A: "green", B: "green", C: "blue", D: "amber", E: "red", "N/A": "default",
  };
  return <Badge variant={map[rating] || "default"} testId={`cii-${rating}`}>{rating}</Badge>;
}

export function vesselStatusVariant(status) {
  if (status === "at_sea") return "green";
  if (status === "in_port") return "blue";
  return "amber";
}

export function alertSeverityVariant(severity) {
  if (severity === "critical") return "red";
  if (severity === "warning") return "amber";
  return "blue";
}

export function portStatusVariant(status) {
  if (status === "online") return "green";
  if (status === "degraded") return "amber";
  return "red";
}

export function engineLoadColor(load) {
  if (load > 85) return "text-[#FF3B30]";
  if (load > 70) return "text-[#FFB000]";
  return "text-[#00E676]";
}

export function AsciiLoader({ text = "LOADING" }) {
  return (
    <div className="text-[#00E676] text-xs uppercase tracking-[0.3em] blink-cursor">
      {text}
    </div>
  );
}
