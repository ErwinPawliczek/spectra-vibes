"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { TrendWeek } from "@/lib/api";
import { formatDate } from "@/lib/format";

const WEEK = 7 * 864e5;
const X0 = Date.UTC(2000, 0, 1);
const X1 = Date.UTC(2002, 1, 28);
const SPLIT = "2001-10-16";
const EVENTS = [
  { date: "2001-08-14", text: "Aug 14 '01 · Skilling resigns" },
  { date: "2001-10-16", text: "Oct 16 '01 · Q3 loss" },
  { date: "2001-12-02", text: "Dec 2 '01 · Bankruptcy" },
];

const MIN_N = 3;
const H = 230;
const LEFT = 46;
const RIGHT = 8;
const TOP = 8;
const BOTTOM = 210; // baseline

const round = (x: number) => Number(x.toFixed(4));

/** Compact numbers for the analyst note. */
export function weeklyStats(rows: TrendWeek[]) {
  const solid = rows.filter((r) => r.n >= MIN_N);
  const pool = solid.length ? solid : rows;
  const peak = pool.reduce((a, b) => (b.avg_score > a.avg_score ? b : a));
  const trough = pool.reduce((a, b) => (b.avg_score < a.avg_score ? b : a));
  const mean = (part: TrendWeek[]) => {
    const n = part.reduce((s, r) => s + r.n, 0);
    return n ? round(part.reduce((s, r) => s + r.avg_score * r.n, 0) / n) : null;
  };
  return {
    peak: { week: peak.week, value: round(peak.avg_score) },
    trough: { week: trough.week, value: round(trough.avg_score) },
    mean_before_2001_10_16: mean(rows.filter((r) => r.week < SPLIT)),
    mean_after_2001_10_16: mean(rows.filter((r) => r.week >= SPLIT)),
  };
}

/** 5-week centered mean, weighted by n; thin weeks are left out. */
function smooth(rows: TrendWeek[]) {
  const solid = rows.filter((r) => r.n >= MIN_N).map((r) => ({ ...r, t: Date.parse(r.week) }));
  return solid.map((r) => {
    const near = solid.filter((o) => Math.abs(o.t - r.t) <= 2 * WEEK);
    const n = near.reduce((s, o) => s + o.n, 0);
    return { t: r.t, v: near.reduce((s, o) => s + o.avg_score * o.n, 0) / n };
  });
}

export default function TrendChart({ rows, sentAt }: { rows: TrendWeek[]; sentAt: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  // Drawn in real pixels, so labels stay legible on narrow screens.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const line = useMemo(() => smooth(rows), [rows]);

  const values = rows.map((r) => r.avg_score);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = (max - min) * 0.1 || 0.001;
  const lo = min - pad;
  const hi = max + pad;

  const plot = Math.max(1, width - LEFT - RIGHT);
  const x = (t: number) => LEFT + (plot * (Math.min(X1, Math.max(X0, t)) - X0)) / (X1 - X0);
  const y = (v: number) => BOTTOM - ((BOTTOM - TOP) * (v - lo)) / (hi - lo);
  const path = (pts: { t: number; v: number }[]) =>
    pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("");

  const raw = rows.map((r) => ({ t: Date.parse(r.week), v: r.avg_score }));

  // The open email's week, on the smoothed line when there is one.
  const sent = sentAt ? Date.parse(sentAt) - WEEK / 2 : null;
  const dots = line.length ? line : raw;
  const mine =
    sent === null || !dots.length
      ? null
      : dots.reduce((a, b) => (Math.abs(b.t - sent) < Math.abs(a.t - sent) ? b : a));

  const at = hover === null ? null : rows[hover];

  function point(e: React.PointerEvent<SVGSVGElement>) {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    for (let i = 1; i < raw.length; i++) {
      if (Math.abs(x(raw[i].t) - px) < Math.abs(x(raw[best].t) - px)) best = i;
    }
    setHover(best);
  }

  return (
    <figure ref={box} className="min-w-0">
      <p aria-live="polite" className="mb-1 min-h-8 text-xs text-black/70">
        {at
          ? `week of ${formatDate(at.week)} · ${(at.avg_score * 100).toFixed(1)}% of ${at.n} emails match`
          : "share of week's emails matching (top 5% most similar) · hover or tap for detail"}
      </p>
      {width > 0 && (
        <svg
          width={width}
          height={H}
          role="img"
          aria-label="Share of each week's emails matching this email's vector, 2000 to 2002"
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
          className="block touch-pan-y select-none"
          fontSize={10}
        >
          {[min, (min + max) / 2, max].map((v, i) => (
            <g key={i}>
              <line x1={LEFT} x2={width - RIGHT} y1={y(v)} y2={y(v)} stroke="#000" strokeOpacity={0.1} />
              <text x={LEFT - 6} y={y(v) + 3} textAnchor="end" fillOpacity={0.6}>
                {(v * 100).toFixed(0)}%
              </text>
            </g>
          ))}

          <path d={path(raw)} fill="none" stroke="#000" strokeOpacity={0.22} strokeWidth={1} />
          <path data-testid="smoothed" d={path(line)} fill="none" stroke="#000" strokeWidth={2} />

          {EVENTS.map((ev, i) => {
            const ex = x(Date.parse(ev.date));
            return (
              <g key={ev.date}>
                <line x1={ex} x2={ex} y1={TOP} y2={BOTTOM} stroke="#000" strokeOpacity={0.5} strokeDasharray="3 3" />
                <text x={ex - 4} y={TOP + 9 + i * 13} textAnchor="end" stroke="#fff" strokeWidth={3} paintOrder="stroke">
                  {ev.text}
                </text>
              </g>
            );
          })}

          {mine && (
            <circle cx={x(mine.t)} cy={y(mine.v)} r={6} fill="#000" stroke="#fff" strokeWidth={2}>
              <title>This email</title>
            </circle>
          )}

          {["2000-01-01", "2000-07-01", "2001-01-01", "2001-07-01", "2002-01-01"]
            .filter((d) => width >= 480 || d.endsWith("01-01"))
            .map((d) => (
              <text key={d} x={x(Date.parse(d))} y={BOTTOM + 14} textAnchor={d === "2000-01-01" ? "start" : "middle"} fillOpacity={0.6}>
                {formatDate(d).replace(/ \d+ /, " ")}
              </text>
            ))}

          {at && (
            <g pointerEvents="none">
              <line x1={x(raw[hover!].t)} x2={x(raw[hover!].t)} y1={TOP} y2={BOTTOM} stroke="#000" />
              <circle cx={x(raw[hover!].t)} cy={y(at.avg_score)} r={3} />
            </g>
          )}
        </svg>
      )}
      <figcaption className="text-xs text-black/50">thin: weekly · bold: 5-week average · ● this email</figcaption>
    </figure>
  );
}
