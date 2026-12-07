"use client";

import { useEffect, useRef, useState } from "react";
import type { BurndownDto } from "@/shared/dto";
import { formatDay } from "@/shared/labels";

const DEFAULT_WIDTH = 640;
const PAD = { top: 16, right: 16, bottom: 30, left: 36 };

/** Tracks the rendered width of an element, so the SVG is drawn 1:1 and its labels keep their size. */
function useElementWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const next = Math.round(entries[0]?.contentRect.width ?? 0);
      if (next > 0) setWidth(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceStep(max: number): number {
  if (max <= 5) return 1;
  const rough = max / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const candidates = [1, 2, 5, 10].map((m) => m * pow);
  return candidates.find((c) => c >= rough) ?? 10 * pow;
}

/**
 * Burndown chart as plain SVG: dashed ideal line, solid line of the actual remaining points.
 * The same data is available to screen readers as a table.
 */
export function BurndownChart({ data, today }: { data: BurndownDto; today: string }) {
  const [containerRef, measuredWidth] = useElementWidth<HTMLElement>(DEFAULT_WIDTH);
  const points = data.points;
  if (points.length === 0) return null;

  const WIDTH = Math.max(measuredWidth, 240);
  const HEIGHT = WIDTH < 480 ? 200 : 240;

  const maxY = Math.max(data.totalPoints, 1);
  const step = niceStep(maxY);
  const top = Math.ceil(maxY / step) * step;
  const innerW = WIDTH - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - (v / top) * innerH;

  const ideal = points.map((p, i) => `${x(i)},${y(p.ideal)}`).join(" ");
  const actualPoints = points.map((p, i) => ({ ...p, i })).filter((p) => p.remaining !== null);
  const actual = actualPoints.map((p) => `${x(p.i)},${y(p.remaining!)}`).join(" ");
  // Roughly one date label per 80 px keeps the axis readable on phones.
  const maxLabels = Math.max(2, Math.floor(innerW / 80));
  const labelEvery = Math.max(1, Math.ceil(points.length / maxLabels));
  const todayIndex = points.findIndex((p) => p.date === today);
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const last = actualPoints.at(-1);

  return (
    <figure ref={containerRef} className="flex flex-col gap-2">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        width={WIDTH}
        height={HEIGHT}
        className="block h-auto w-full"
        role="img"
        aria-label={`Wykres spalania: ${data.totalPoints} pkt w sprincie, pozostało ${data.remainingPoints} pkt.`}
        data-testid="burndown-chart"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth="1" />
            <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--text-subtle)" className="font-mono">
              {t}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          i === points.length - 1 || (i % labelEvery === 0 && points.length - 1 - i >= Math.ceil(labelEvery * 0.6)) ? (
            <text key={p.date} x={x(i)} y={HEIGHT - 10} textAnchor="middle" fontSize="11" fill="var(--text-subtle)">
              {formatDay(p.date)}
            </text>
          ) : null,
        )}
        {todayIndex >= 0 ? (
          <g>
            <line x1={x(todayIndex)} x2={x(todayIndex)} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--border-strong)" strokeDasharray="2 3" />
            <text x={x(todayIndex)} y={PAD.top - 4} textAnchor="middle" fontSize="10" fill="var(--text-subtle)">
              dziś
            </text>
          </g>
        ) : null}
        <polyline points={ideal} fill="none" stroke="var(--text-subtle)" strokeWidth="1.5" strokeDasharray="5 4" />
        {actualPoints.length > 0 ? (
          <polyline points={actual} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        ) : null}
        {actualPoints.map((p) => (
          <circle key={p.date} cx={x(p.i)} cy={y(p.remaining!)} r="2.75" fill="var(--surface)" stroke="var(--accent)" strokeWidth="1.5" />
        ))}
        {last ? (
          <text x={x(last.i) + 6} y={y(last.remaining!) - 6} fontSize="11" fill="var(--accent)" className="font-mono">
            {last.remaining}
          </text>
        ) : null}
      </svg>
      <figcaption className="flex flex-wrap items-center gap-4 text-[12px] text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <svg width="18" height="6" aria-hidden>
            <line x1="0" x2="18" y1="3" y2="3" stroke="var(--accent)" strokeWidth="2" />
          </svg>
          Pozostało (pkt)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="18" height="6" aria-hidden>
            <line x1="0" x2="18" y1="3" y2="3" stroke="var(--text-subtle)" strokeWidth="1.5" strokeDasharray="4 3" />
          </svg>
          Linia idealna
        </span>
      </figcaption>
      <table className="sr-only">
        <caption>Pozostałe punkty w kolejnych dniach sprintu</caption>
        <thead>
          <tr>
            <th scope="col">Dzień</th>
            <th scope="col">Pozostało</th>
            <th scope="col">Ideał</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.date}>
              <td>{formatDay(p.date)}</td>
              <td>{p.remaining ?? "–"}</td>
              <td>{p.ideal}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
