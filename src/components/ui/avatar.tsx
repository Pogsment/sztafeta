/** Initials avatar. Deliberately monochrome: colour is reserved for meaning. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]![0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]![0] ?? "") : "";
  return (first + last).toUpperCase();
}

export function Avatar({ name, size = 24, className = "" }: { name: string | null; size?: number; className?: string }) {
  const label = name ?? "Nieprzypisane";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border font-medium select-none ${
        name ? "border-line-strong bg-surface-muted text-ink-muted" : "border-dashed border-line-strong text-ink-subtle"
      } ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.4)) }}
      title={label}
      role="img"
      aria-label={label}
    >
      {name ? initials(name) : ""}
    </span>
  );
}

export function AvatarGroup({ names, max = 4 }: { names: string[]; max?: number }) {
  const shown = names.slice(0, max);
  const hidden = names.length - shown.length;
  return (
    <div className="flex items-center -space-x-1.5" aria-label={`Zespół: ${names.join(", ")}`} role="group">
      {shown.map((name) => (
        <Avatar key={name} name={name} size={28} className="ring-2 ring-bg" />
      ))}
      {hidden > 0 ? (
        <span className="inline-flex size-7 items-center justify-center rounded-full border border-line-strong bg-surface text-[11px] text-ink-muted ring-2 ring-bg">
          +{hidden}
        </span>
      ) : null}
    </div>
  );
}
