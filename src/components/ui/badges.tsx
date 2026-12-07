import type { TaskPriority } from "@/domain/model";
import { PRIORITY_LABELS } from "@/shared/labels";

/** Priority is one of the few places where colour carries meaning: low neutral, medium amber, high red. */
const PRIORITY_CLASSES: Record<TaskPriority, string> = {
  low: "border-line-strong text-ink-muted",
  medium: "border-warning/45 bg-warning-soft text-warning",
  high: "border-danger/45 bg-danger-soft text-danger",
};

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return (
    <span className={`inline-flex h-5 items-center rounded border px-1.5 text-[11px] font-medium ${PRIORITY_CLASSES[priority]}`}>
      {PRIORITY_LABELS[priority]}
    </span>
  );
}

export function PointsChip({ points, title }: { points: number | null; title?: string }) {
  const label = points === null ? "Bez estymacji" : `${points} pkt`;
  return (
    <span
      className={`inline-flex h-5 min-w-6 items-center justify-center rounded border px-1.5 font-mono text-[11px] tabular ${
        points === null ? "border-dashed border-line-strong text-ink-subtle" : "border-line-strong text-ink"
      }`}
      title={title ?? label}
      aria-label={label}
    >
      {points ?? "–"}
    </span>
  );
}

export function LabelChip({ label }: { label: string }) {
  return <span className="inline-flex h-5 items-center rounded bg-surface-muted px-1.5 text-[11px] text-ink-muted">{label}</span>;
}

export function TaskKey({ value, className = "" }: { value: string; className?: string }) {
  return <span className={`font-mono text-[12px] tracking-tight text-ink-subtle ${className}`}>{value}</span>;
}
