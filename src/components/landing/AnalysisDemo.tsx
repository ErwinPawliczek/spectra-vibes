"use client";

import { useEffect, useRef, useState } from "react";
import PopButton from "@/components/PopButton";
import data from "./demo.json";
import {
  FakeCursor,
  PRESSED,
  SERIF,
  centerOf,
  day,
  follow,
  timeline,
  toTop,
  useReducedMotion,
  type Point,
} from "./shared";

const EVENTS = [
  { date: "2001-08-14", label: "Aug 14 Skilling resigns", row: 2 },
  { date: "2001-10-16", label: "Oct 16 Q3 loss", row: 1 },
  { date: "2001-12-02", label: "Dec 2 Bankruptcy", row: 0 },
];

const time = (iso: string) => new Date(iso).getTime();
const trend = data.trend;
const smooth = trend.map((_, i) => {
  const near = trend.slice(Math.max(0, i - 2), i + 3);
  return near.reduce((sum, w) => sum + w.avg, 0) / near.length;
});
// Scale to the 98th percentile of solid weeks so a thin-week spike doesn't squash the peak.
const solidVals = trend.filter((w) => w.n >= 10).map((w) => w.avg);
const pool = [...(solidVals.length ? solidVals : trend.map((w) => w.avg)), ...smooth].sort((a, b) => a - b);
const lo = pool[0];
const hi = pool[Math.min(pool.length - 1, Math.floor(pool.length * 0.98))];
const yMin = Math.max(0, lo - (hi - lo) * 0.04);
const yMax = hi + (hi - lo) * 0.04;
const t0 = time(trend[0].week);
const t1 = time(trend[trend.length - 1].week);
const mine = trend.reduce(
  (found, w, i) => (time(w.week) <= time((data.analysisItem ?? data.item).sent_at) ? i : found),
  0,
);
const maxN = Math.max(...data.companions.map((c) => c.n));

function Chart({ drawn, events, dot }: { drawn: boolean; events: number; dot: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const el = ref.current!;
    const seen = new ResizeObserver(() => setWidth(el.clientWidth));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  const H = 220;
  const x = (iso: string) => 40 + ((time(iso) - t0) / (t1 - t0)) * (width - 48);
  const y = (v: number) => 60 + (1 - (Math.min(v, yMax) - yMin) / (yMax - yMin)) * (H - 82);
  const path = (values: number[]) =>
    values.map((v, i) => `${i ? "L" : "M"}${x(trend[i].week)} ${y(v)}`).join("");

  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={H} role="img" aria-label="Share of each week's emails matching this vector over time">
        <defs>
          <clipPath id="landing-trend-clip">
            <rect x={36} y={20} width={Math.max(0, width - 36)} height={H - 40} />
          </clipPath>
        </defs>
        {[yMin, yMax].map((v) => (
          <text key={v} x={0} y={y(v) + 4} fontSize="10" fill="#666">
            {`${(v * 100).toFixed(0)}%`}
          </text>
        ))}
        <line x1={40} x2={width - 8} y1={H - 22} y2={H - 22} stroke="#ddd" />
        {["2000-01-03", "2001-01-01", "2002-01-01"].map((d) => (
          <text key={d} x={x(d)} y={H - 8} fontSize="10" fill="#666">
            {d.slice(0, 4)}
          </text>
        ))}
        <path clipPath="url(#landing-trend-clip)" d={path(trend.map((w) => w.avg))} fill="none" stroke="#ccc" />
        <path
          clipPath="url(#landing-trend-clip)"
          d={path(smooth)}
          fill="none"
          stroke="#000"
          strokeWidth="2"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={drawn ? 0 : 1}
          className="transition-[stroke-dashoffset] duration-[2500ms] ease-linear motion-reduce:transition-none"
        />
        {EVENTS.map((e, i) => (
          <g
            key={e.date}
            className="transition-opacity duration-300 motion-reduce:transition-none"
            opacity={i < events ? 1 : 0}
          >
            <line
              x1={x(e.date)}
              x2={x(e.date)}
              y1={4 + e.row * 16}
              y2={H - 22}
              stroke="#666"
              strokeDasharray="3 3"
            />
            <text x={x(e.date) - 4} y={13 + e.row * 16} fontSize="10" textAnchor="end">
              {e.label}
            </text>
          </g>
        ))}
        <rect
          x={x(trend[mine].week) - 5}
          y={y(smooth[mine]) - 5}
          width="10"
          height="10"
          fill="#000"
          stroke="#fff"
          strokeWidth="2"
          className="origin-center transition-[opacity,scale] duration-300 [transform-box:fill-box] motion-reduce:transition-none"
          style={{ opacity: dot ? 1 : 0, scale: dot ? "1" : "3" }}
        />
      </svg>
      <p className="text-[10px] text-[#666]">
        Share of week's emails matching (top 5% most similar), 5-week smoothed · ■ week of this email
      </p>
    </div>
  );
}

const shown = (on: boolean) =>
  `transition-[opacity,translate] duration-300 motion-reduce:transition-none ${
    on ? "translate-x-0 opacity-100" : "-translate-x-3 opacity-0"
  }`;

const START = {
  cursor: null as Point | null,
  pressed: false,
  panel: false,
  drawn: false,
  events: 0,
  dot: false,
  echoes: 0,
  companions: 0,
  chars: -1,
  visible: true,
};

export default function AnalysisDemo() {
  const reduced = useReducedMotion();
  const [run, setRun] = useState(0);
  const [cycle, setCycle] = useState(0);
  const [s, setS] = useState(() =>
    reduced
      ? {
          ...START,
          panel: true,
          drawn: true,
          events: EVENTS.length,
          dot: true,
          echoes: data.echoes.length,
          companions: data.companions.length,
          chars: data.note.length,
        }
      : START,
  );
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLSpanElement>(null);
  const chart = useRef<HTMLDivElement>(null);
  const lists = useRef<HTMLDivElement>(null);
  const companions = useRef<HTMLDivElement>(null);
  const note = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduced) return;
    const { wait, stop } = timeline();
    const set = (patch: Partial<typeof START>) => setS((prev) => ({ ...prev, ...patch }));
    (async () => {
      for (;;) {
        setS(START);
        setCycle((n) => n + 1);
        toTop(box.current);
        await wait(400);
        set({ cursor: centerOf(button, box) });
        await wait(800);
        set({ pressed: true });
        await wait(250);
        set({ pressed: false, panel: true });
        await wait(200);
        set({ cursor: null, drawn: true });
        follow(chart.current);
        await wait(2500);
        for (let i = 1; i <= EVENTS.length; i++) {
          set({ events: i });
          await wait(300);
        }
        set({ dot: true });
        await wait(500);
        follow(lists.current);
        for (let i = 1; i <= data.echoes.length; i++) {
          set({ echoes: i });
          await wait(150);
        }
        await wait(500);
        follow(companions.current);
        for (let i = 1; i <= data.companions.length; i++) {
          set({ companions: i });
          await wait(150);
        }
        await wait(500);
        set({ chars: 0 });
        follow(note.current);
        for (let c = 3; c < data.note.length + 3; c += 3) {
          await wait(25);
          set({ chars: c });
        }
        await wait(2000);
        set({ visible: false });
        await wait(300);
      }
    })();
    return stop;
  }, [reduced, run]);

  const { item } = data;

  return (
    <div
      ref={box}
      className={`relative p-4 transition-opacity duration-300 ${s.visible ? "opacity-100" : "opacity-0"}`}
    >
      <div className="flex flex-col gap-3 border border-[#ddd] p-3 md:flex-row md:items-center">
        <div className="min-w-0 flex-1" style={{ fontFamily: SERIF }}>
          <h3 className="text-base font-bold">{(data.analysisItem ?? data.item).subject}</h3>
          <p className="text-xs break-all text-[#666]">
            {(data.analysisItem ?? data.item).sender} · {day((data.analysisItem ?? data.item).sent_at)}
          </p>
        </div>
        <span ref={button} className="inline-flex">
          <PopButton
            onClick={() => setRun((n) => n + 1)}
            className="btn-light w-full text-sm"
            style={s.pressed ? PRESSED : undefined}
          >
            Analyze vector in database
          </PopButton>
        </span>
      </div>

      <div key={cycle} className={`mt-4 ${s.panel ? "" : "invisible"}`}>
        <div ref={chart}>
          <Chart drawn={s.drawn} events={s.events} dot={s.dot} />
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div ref={lists} className="min-w-0">
            <h4 className="text-xs font-bold">Echoes: nearest emails at other times</h4>
            <ul className="mt-1">
              {data.echoes.map((e, i) => (
                <li
                  key={e.subject}
                  className={`border-b border-[#ddd] py-1.5 text-xs ${shown(i < s.echoes)}`}
                >
                  <p className="flex justify-between gap-2 text-[#666]">
                    <span className="truncate">
                      {day(e.sent_at)} · {e.sender}
                    </span>
                    <span className="tabular-nums">{e.similarity.toFixed(3)}</span>
                  </p>
                  <p className="truncate">{e.subject}</p>
                </li>
              ))}
            </ul>
          </div>
          <div ref={companions} className="min-w-0">
            <h4 className="text-xs font-bold">Companions: people this email clusters with</h4>
            <ul className="mt-1">
              {data.companions.map((c, i) => (
                <li key={c.sender} className={`py-1.5 text-xs ${shown(i < s.companions)}`}>
                  <p className="flex justify-between gap-2">
                    <span className="truncate">{c.sender}</span>
                    <span className="tabular-nums">{c.n}</span>
                  </p>
                  <div className="mt-1 h-2 bg-black" style={{ width: `${(c.n / maxN) * 100}%` }} />
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div ref={note} className={`mt-4 border border-[#ddd] p-3 ${s.chars < 0 ? "invisible" : ""}`}>
          <h4 className="text-xs font-bold">Analyst note · Claude Haiku</h4>
          <div className="relative mt-1 text-sm leading-relaxed">
            <p className="invisible">{data.note}</p>
            <p className="absolute inset-0">{data.note.slice(0, Math.max(0, s.chars))}</p>
          </div>
        </div>
      </div>
      <FakeCursor at={s.cursor} />
    </div>
  );
}
