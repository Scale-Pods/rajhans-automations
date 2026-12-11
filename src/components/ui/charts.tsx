"use client";

import { useEffect, useRef, useState } from "react";

// Validated for colour-vision deficiency on white, used in this fixed order.
export const SERIES = ["#008a41", "#2a6fbb", "#c0601f", "#7d4fa6", "#8a7200"];

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * step).find((m) => m >= v) ?? v;
}

export type Series = { name: string; values: number[] };

export function TimeChart({ labels, series, format, type = "bar", height = 220, summary }: {
  labels: string[];
  series: Series[];
  format: (v: number) => string;
  type?: "bar" | "line";
  height?: number;
  /** Accessible description. */
  summary: string;
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const left = 54, bottom = 22, top = 8;
  const inner = Math.max(0, width - left - 6);
  const plot = height - bottom - top;
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const slot = labels.length ? inner / labels.length : 0;
  const x = (i: number) => left + slot * i + slot / 2;
  const y = (v: number) => top + plot - (v / max) * plot;
  const every = Math.max(1, Math.ceil(labels.length / Math.max(1, Math.floor(inner / 52))));
  const bar = Math.max(2, Math.min(18, (slot * 0.7) / series.length - 2));
  const empty = series.every((s) => s.values.every((v) => !v));

  return (
    <div>
      {series.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
          {series.map((s, i) => (
            <span key={s.name} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES[i] }} /> {s.name}
            </span>
          ))}
        </div>
      )}
      <div ref={ref} className="relative" style={{ height }}>
        {empty ? (
          <div className="flex h-full items-center justify-center text-[13px] text-muted">No activity in this period.</div>
        ) : width > 0 && (
          <svg width={width} height={height} role="img" aria-label={summary} onPointerLeave={() => setHover(null)}>
            {[0, 0.5, 1].map((f) => (
              <g key={f}>
                <line x1={left} x2={width - 6} y1={y(max * f)} y2={y(max * f)} stroke="#e2e6e3" />
                <text x={left - 8} y={y(max * f) + 4} textAnchor="end" fontSize="11" fill="#636d66">{format(max * f)}</text>
              </g>
            ))}
            {hover !== null && <rect x={left + slot * hover} y={top} width={slot} height={plot} fill="#171c19" opacity="0.045" />}
            {type === "bar"
              ? series.map((s, k) =>
                  s.values.map((v, i) => {
                    const h = (v / max) * plot;
                    const bx = x(i) - (series.length * (bar + 2)) / 2 + k * (bar + 2) + 1;
                    const r = Math.min(3, bar / 2, h);
                    return v > 0 && <path key={`${k}-${i}`} fill={SERIES[k]} d={`M${bx},${top + plot}v${-(h - r)}q0,${-r} ${r},${-r}h${bar - 2 * r}q${r},0 ${r},${r}v${h - r}z`} />;
                  }))
              : series.map((s, k) => (
                  <g key={s.name}>
                    <polyline fill="none" stroke={SERIES[k]} strokeWidth="2" strokeLinejoin="round" points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
                    {(labels.length < 16 || hover !== null) &&
                      s.values.map((v, i) => (labels.length < 16 || i === hover) && <circle key={i} cx={x(i)} cy={y(v)} r="4" fill={SERIES[k]} stroke="#fff" strokeWidth="2" />)}
                  </g>
                ))}
            {labels.map((l, i) => i % every === 0 && <text key={i} x={x(i)} y={height - 6} textAnchor="middle" fontSize="11" fill="#636d66">{l}</text>)}
            {labels.map((l, i) => (
              <rect key={i} x={left + slot * i} y={0} width={slot} height={height} fill="transparent" onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} />
            ))}
          </svg>
        )}
        {hover !== null && !empty && (
          <div
            className="pointer-events-none absolute top-0 z-10 rounded border border-line bg-white px-2.5 py-1.5 text-[12px] shadow-md"
            style={x(hover) > width / 2 ? { right: width - x(hover) + 10 } : { left: x(hover) + 10 }}
          >
            <div className="font-bold text-ink">{labels[hover]}</div>
            {series.map((s, i) => (
              <div key={s.name} className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="h-2 w-2 rounded-sm" style={{ background: SERIES[i] }} />
                {s.name}: <span className="font-bold text-ink">{format(s.values[hover])}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="sr-only">
      <table>
        <caption>{summary}</caption>
        <thead><tr><th>Period</th>{series.map((s) => <th key={s.name}>{s.name}</th>)}</tr></thead>
        <tbody>{labels.map((l, i) => <tr key={i}><td>{l}</td>{series.map((s) => <td key={s.name}>{format(s.values[i])}</td>)}</tr>)}</tbody>
      </table>
      </div>
    </div>
  );
}

/** Ranked horizontal bars, labelled directly. */
export function RankBars({ items, format, color = SERIES[0] }: {
  items: { label: string; value: number; note?: string }[];
  format: (v: number) => string;
  color?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="py-6 text-center text-[13px] text-muted">No activity in this period.</p>;
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item.label} title={`${item.label}: ${format(item.value)}`}>
          <div className="flex justify-between gap-3 text-[12.5px]">
            <span className="truncate font-semibold text-ink">{item.label}{item.note && <span className="ml-1.5 font-normal text-muted">{item.note}</span>}</span>
            <span className="shrink-0 tabular-nums">{format(item.value)}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-r bg-canvas">
            <div className="h-full rounded-r" style={{ width: `${(item.value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
