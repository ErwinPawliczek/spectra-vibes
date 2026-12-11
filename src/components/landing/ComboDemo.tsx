"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import PopButton from "@/components/PopButton";
import data from "./demo.json";
import combo from "./combo3d.json";

// Same 3D comparison as the Manipulate popup: white wireframe original, red where it changed most.
const CompareTerrain = dynamic(() => import("@/components/library/CompareTerrain"), {
  ssr: false,
  loading: () => <div className="h-40 border border-[#ddd] bg-black" />,
});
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

type Score = { name: string; score: number; custom?: boolean };
type Term = "pirate" | "minus";

const minus = combo.minus;
const rewrites: Record<Term, { text: string; scores: Score[] }> = {
  pirate: data.rewrites.pirate,
  minus: { text: minus.text, scores: minus.scores },
};
const original: Score[] = data.original;
const top = original
  .filter((s) => !s.custom)
  .sort((a, b) => Math.abs(b.score) - Math.abs(a.score))
  .slice(0, 5)
  .map((s) => s.name);
const SCALE = Math.max(
  ...[original, rewrites.pirate.scores, rewrites.minus.scores].flatMap((list) =>
    list.map((s) => Math.abs(s.score)),
  ),
);

function Bars({ term, scores }: { term: string; scores: Score[] }) {
  return (
    <ul className="mt-1 text-xs">
      {top.map((name) => {
        const score = scores.find((s) => s.name === name)?.score ?? 0;
        const width = `${(Math.abs(score) / SCALE) * 50}%`;
        return (
          <li key={name} className="flex items-center gap-2 py-0.5">
            <span className={`w-28 shrink-0 truncate ${name === term ? "font-bold" : ""}`}>
              {name}
            </span>
            <span className="relative h-3 flex-1 bg-[#f4f4f4]">
              <span
                className="absolute inset-y-0 right-1/2 bg-[#999] transition-[width] duration-[600ms] motion-reduce:transition-none"
                style={{ width: score < 0 ? width : 0 }}
              />
              <span
                className="absolute inset-y-0 left-1/2 bg-black transition-[width] duration-[600ms] motion-reduce:transition-none"
                style={{ width: score > 0 ? width : 0 }}
              />
              <span className="absolute -inset-y-0.5 left-1/2 w-px bg-black" />
            </span>
            <span className="w-14 shrink-0 text-right tabular-nums">
              {score > 0 ? "+" : ""}
              {score.toFixed(3)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}


type Phrase = { phrase: string; before: number; after: number; shift: number };
const phrases: Record<Term, Phrase> = {
  pirate: (data as unknown as { phrase: Record<string, Phrase> }).phrase.pirate,
  minus: { phrase: minus.phrase, before: minus.before, after: minus.after, shift: minus.shift },
};

/** Cosine similarity to the embedded phrase, auto-scaled across before/after so the change is visible. */
function PhraseBar({ term, shown }: { term: Term; shown: "before" | "after" }) {
  const p = phrases[term];
  const lo = Math.min(p.before, p.after);
  const hi = Math.max(p.before, p.after);
  const span = hi - lo || 1;
  const floor = lo - span * 0.35;
  const ceil = hi + span * 0.1;
  const v = shown === "after" ? p.after : p.before;
  const pct = ((v - floor) / (ceil - floor)) * 100;
  return (
    <div className="mt-2 border-t border-[#ddd] pt-2 text-xs">
      <p className="text-[11px] text-[#666]">
        Similarity to the phrase “{p.phrase}” · {shown === "after" ? "rewrite" : "original"}
      </p>
      <div className="mt-1 flex items-center gap-2">
        <span className="relative h-3 flex-1 bg-[#f4f4f4]">
          <span
            className={`absolute inset-y-0 left-0 transition-[width] duration-[600ms] motion-reduce:transition-none ${shown === "after" ? "bg-black" : "bg-[#999]"}`}
            style={{ width: `${pct}%` }}
          />
        </span>
        <span className="w-14 shrink-0 text-right font-bold tabular-nums">{v.toFixed(3)}</span>
      </div>
      <p className="mt-0.5 text-[10px] text-[#888]">
        bar scaled to {floor.toFixed(3)}–{ceil.toFixed(3)} · before {p.before.toFixed(3)} → after {p.after.toFixed(3)}
      </p>
    </div>
  );
}

const label = (term: Term) => (term === "minus" ? "legal" : "Pirate");
const sign = (term: Term) => (term === "minus" ? "−" : "+");
const v3 = combo.vectors3d;

const START = {
  term: "pirate" as Term,
  cursor: null as Point | null,
  pressed: false,
  chip: false,
  typed: 0,
  chars: 0,
  scored: false,
  visible: true,
};

export default function ComboDemo() {
  const reduced = useReducedMotion();
  const [run, setRun] = useState(0);
  const [s, setS] = useState(() =>
    reduced
      ? {
          ...START,
          chip: true,
          typed: 6,
          chars: data.rewrites.pirate.text.length,
          scored: true,
        }
      : START,
  );
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLSpanElement>(null);
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduced) return;
    const { wait, stop } = timeline();
    const set = (patch: Partial<typeof START>) => setS((prev) => ({ ...prev, ...patch }));
    (async () => {
      for (let i = 0; ; i++) {
        const term: Term = i % 2 ? "minus" : "pirate";
        const { text } = rewrites[term];
        setS({ ...START, term });
        toTop(box.current);
        await wait(500);
        set({ cursor: centerOf(button, box) });
        await wait(800);
        set({ pressed: true });
        await wait(250);
        set({ pressed: false, chip: true });
        for (let c = 1; c <= term.length; c++) {
          await wait(80);
          set({ typed: c });
        }
        await wait(250);
        set({ cursor: null });
        follow(right.current);
        // About 5 s of typing whatever the length.
        const step = Math.ceil(text.length / 200);
        for (let c = step; c < text.length + step; c += step) {
          await wait(25);
          set({ chars: c });
        }
        set({ scored: true });
        follow(right.current);
        await wait(3000);
        set({ visible: false });
        await wait(300);
      }
    })();
    return stop;
  }, [reduced, run]);

  const { item } = data;
  const rewrite = rewrites[s.term];

  return (
    <div
      ref={box}
      className={`relative p-4 transition-opacity duration-300 ${s.visible ? "opacity-100" : "opacity-0"}`}
    >
      <div className="flex min-h-11 flex-wrap items-center gap-3">
        <span ref={button}>
          <PopButton
            onClick={() => setRun((n) => n + 1)}
            className="btn-light text-sm"
            style={s.pressed ? PRESSED : undefined}
          >
            {sign(s.term)} Vector
          </PopButton>
        </span>
        {s.chip && (
          <>
            <span className="border border-black bg-black px-2 py-1 text-xs text-white">
              {s.term === "minus" ? "− Vector: legal" : `+ ${label(s.term)}`}
            </span>
            <span className="min-h-8 w-32 border border-[#999] px-2 py-1 text-sm">
              {label(s.term).toLowerCase().slice(0, s.typed)}
              {s.typed < label(s.term).length && "▏"}
            </span>
          </>
        )}
      </div>

      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div ref={left} className="min-w-0">
          <div className="border border-[#ddd] p-3" style={{ fontFamily: SERIF }}>
            <p className="text-xs break-all text-[#666]">
              {item.sender} · {day(item.sent_at)}
            </p>
            <h3 className="mt-1 text-base font-bold">{item.subject}</h3>
            <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">{item.body}</p>
          </div>
          <h4 className="mt-3 text-xs font-bold uppercase">Vector</h4>
          <Bars term={label(s.term).toLowerCase()} scores={original} />
          <PhraseBar term={s.term} shown="before" />
        </div>

        <div ref={right} className="min-w-0">
          <div className="border border-[#ddd] p-3" style={{ fontFamily: SERIF }}>
            <p className="text-xs text-[#666]">Rewrite</p>
            {/* The full text, hidden, holds the height so nothing jumps while typing. */}
            <div className="relative mt-2 text-sm leading-relaxed whitespace-pre-line">
              <p className="invisible">{rewrite.text}</p>
              <p className="absolute inset-0">
                {s.chars ? (
                  rewrite.text.slice(0, s.chars)
                ) : (
                  <span className="text-[#aaa]">Add a vector to rewrite this email…</span>
                )}
              </p>
            </div>
          </div>
          <div className={s.chars ? "" : "invisible"}>
            <p className="mt-2 text-xs text-[#666]">Synthetic rewrite by Claude Haiku</p>
            <h4 className="mt-2 text-xs font-bold uppercase">Vector</h4>
            <Bars key={s.term} term={label(s.term).toLowerCase()} scores={s.scored ? rewrite.scores : original} />
            <PhraseBar term={s.term} shown={s.scored ? "after" : "before"} />
            {s.scored && (
              <p className="mt-2 text-xs">
                Overall shift: similarity of rewrite to original ={" "}
                <span className="font-bold tabular-nums">{phrases[s.term].shift.toFixed(3)}</span>
              </p>
            )}
          </div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 [&_figcaption]:text-[#555] [&_figcaption_span>span]:border-[#555]">
        <div className="min-w-0">
          <p className="mb-1 text-[11px] text-[#666]">Original vector</p>
          <CompareTerrain original={v3.original} current={v3.original} className="h-40 sm:h-48" currentLabel="original" />
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-[11px] text-[#666]">
            {s.scored
              ? `${sign(s.term)} ${label(s.term).toLowerCase()} rewrite overlaid · red = changed most${s.term === "minus" ? " (removed)" : ""}`
              : "Rewrite overlaid · appears after the rewrite"}
          </p>
          <CompareTerrain
            original={v3.original}
            current={s.scored ? (s.term === "minus" ? v3.minus : v3.pirate) : v3.original}
            className="h-40 sm:h-48"
            currentLabel="rewritten"
          />
        </div>
      </div>
      <FakeCursor at={s.cursor} />
    </div>
  );
}
