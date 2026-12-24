export function StatusPulse({
  ok = true,
  label,
  className = "",
}: {
  ok?: boolean;
  label?: string;
  className?: string;
}) {
  const color = ok ? "bg-emerald-400" : "bg-amber-400";
  const ring = ok ? "bg-emerald-400" : "bg-amber-400";
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className="relative inline-flex h-2.5 w-2.5">
        <span className={`absolute inline-flex h-full w-full animate-[pulse-ring_1.8s_ease-out_infinite] rounded-full opacity-60 ${ring}`} />
        <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${color} shadow-[0_0_8px_rgba(52,211,153,0.8)]`} />
      </span>
      {label ? <span className="text-xs font-medium text-slate-400">{label}</span> : null}
    </span>
  );
}
