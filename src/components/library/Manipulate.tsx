"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import AsciiVideo from "@/components/AsciiVideo";
import PopButton from "@/components/PopButton";
import { Scrollable } from "@/components/ScrollIndicator";
import {
  embed,
  getDirections,
  getItem,
  itemScores,
  matchItems,
  rewrite,
  type Direction,
  type Item,
  type ItemScore,
} from "@/lib/api";
import { label } from "@/lib/format";
import { add, dot, normalize, scale, type Vec } from "@/lib/vec";
import Popup from "./Popup";

const CompareTerrain = dynamic(() => import("./CompareTerrain"), {
  ssr: false,
  loading: () => <div className="shimmer h-56 border border-white/10" />,
});
import ToneBars from "./ToneBars";

export type VectorChip = {
  label: string;
  sign: 1 | -1;
  strength: number;
  vec: Vec;
  pos_text: string;
  neg_text: string;
};

const NEUTRAL = "a neutral business email";
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

type Tone = { name: string; before: number; after: number };
type Result = { text: string; model: string; used: string; tones: Tone[] | null; toneError: string | null };

type Props = {
  item: Item;
  /** The manipulated vector, used to pick grounding neighbors. */
  v: Vec;
  chips: VectorChip[];
  setChips: Dispatch<SetStateAction<VectorChip[]>>;
  hidden: boolean;
  onClose: () => void;
};

export default function Manipulate({ item, v, chips, setChips, hidden, onClose }: Props) {
  const [scores, setScores] = useState<ItemScore[] | null>(null);
  const [scoresError, setScoresError] = useState<string | null>(null);
  const [directions, setDirections] = useState<Direction[] | null>(null);
  const [directionsError, setDirectionsError] = useState<string | null>(null);

  const [picker, setPicker] = useState<1 | -1 | null>(null);
  const [text, setText] = useState("");
  const [embedding, setEmbedding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  // Real embedding of the rewrite, for the 3D comparison.
  const [rewriteState, setRewriteState] = useState<{ vec: Vec; key: string } | null>(null);
  const running = useRef(false);
  // Changing the chips supersedes an earlier rewrite in the 3D comparison.
  const chipKey = chips.map((c) => `${c.label}${c.sign}${c.strength}`).join("|");
  const out = useRef<HTMLDivElement>(null);

  useEffect(() => {
    itemScores(item.id).then(setScores, (e) => setScoresError(message(e)));
    getDirections().then(setDirections, (e) => setDirectionsError(message(e)));
  }, [item.id]);

  useEffect(() => {
    if (busy || result) out.current?.scrollIntoView({ block: "nearest" });
  }, [busy, result]);

  function addChip(chip: Omit<VectorChip, "strength">) {
    setChips((all) => [...all.filter((c) => c.label !== chip.label), { ...chip, strength: 0.6 }]);
    setPicker(null);
    setText("");
  }

  async function addText(sign: 1 | -1) {
    const term = text.trim();
    if (!term || embedding) return;
    setEmbedding(true);
    setAddError(null);
    try {
      const [a, b] = await embed([term, NEUTRAL]);
      addChip({ label: term, sign, vec: normalize(add(a, scale(b, -1))), pos_text: term, neg_text: NEUTRAL });
    } catch (e) {
      setAddError(message(e));
    }
    setEmbedding(false);
  }

  async function run() {
    if (!chips.length || running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    setResult(null);
    setRewriteState(null);
    try {
      const near = (await matchItems(v, 3)).filter((h) => h.id !== item.id).slice(0, 2);
      const full = await Promise.all(near.map((h) => getItem(h.id)));
      const res = await rewrite({
        text: (item.body ?? "").slice(0, 1500),
        subject: item.subject ?? "",
        chips: chips.map(({ label, sign, strength, pos_text, neg_text }) => ({
          label,
          sign,
          strength,
          pos_text,
          neg_text,
        })),
        neighbors: full.map((n) => ({ subject: n.subject ?? "", body: (n.body ?? "").slice(0, 800) })),
      });
      const used = chips.map((c) => `${c.sign > 0 ? "+" : "−"}${label(c.label)} ${c.strength.toFixed(2)}`).join(" · ");
      const next: Result = { ...res, used, tones: null, toneError: null };
      setResult(next);

      // Score the new text on the same directions as the original.
      try {
        const [emb, dirs] = await Promise.all([
          embed(`${item.subject ?? ""}\n\n${res.text}`.slice(0, 2000)),
          directions ?? getDirections(),
        ]);
        setRewriteState({ vec: emb, key: chipKey });
        const tones = dirs
          .map((d) => ({ name: d.name, before: dot(item.embedding, d.vec), after: dot(emb, d.vec) }))
          .sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before));
        setResult({ ...next, tones });
      } catch (e) {
        setResult({ ...next, toneError: message(e) });
      }
    } catch (e) {
      setError(message(e));
    }
    running.current = false;
    setBusy(false);
  }

  // A rewrite only counts while the chips it was made with are unchanged.
  const rewriteVec = rewriteState && rewriteState.key === chipKey ? rewriteState.vec : null;

  return (
    <Popup
      name="manipulate"
      label="Manipulate"
      hidden={hidden}
      onClose={onClose}
      initial={(w) => ({ x: w - 436, y: 110 })}
      className="max-md:h-[55dvh] md:max-h-[min(720px,calc(100dvh-8rem))] md:w-[420px]"
      title={<h2 className="text-xs font-bold">Manipulate the email to fit different vector criteria</h2>}
    >
      <Scrollable className="flex-auto" innerClassName="flex flex-col gap-4 overscroll-contain p-4 [&>*]:shrink-0">
        <CompareTerrain
          original={item.embedding}
          current={rewriteVec ?? v}
          currentLabel={rewriteVec ? "rewritten" : "manipulated"}
          active={!hidden}
        />
        <section>
          <h3 className="mb-2 text-xs text-white/50">tone · percentile in the database</h3>
          {scores ? (
            <ToneBars scores={scores} />
          ) : scoresError ? (
            <p role="alert" className="text-xs text-white/70">Tone scores unavailable: {scoresError}</p>
          ) : (
            <div className="shimmer h-32 border border-white/10" />
          )}
        </section>

        <div className="flex gap-3">
          {([1, -1] as const).map((sign) => (
            <PopButton
              key={sign}
              onClick={() => setPicker(picker === sign ? null : sign)}
              aria-expanded={picker === sign}
              className="flex-1 text-sm aria-expanded:!border-white aria-expanded:!bg-white aria-expanded:!text-black"
            >
              {sign > 0 ? "+" : "−"} Vector
            </PopButton>
          ))}
        </div>

        {picker !== null && (
          <div className="anim-fade flex flex-col gap-3 border border-white/30 p-3">
            <p className="text-xs text-white/60">{picker > 0 ? "Move toward…" : "Move away from…"}</p>
            {directions ? (
              <div className="flex flex-wrap gap-2">
                {directions.map((d) => (
                  <PopButton
                    key={d.id}
                    onClick={() =>
                      addChip({ label: d.name, sign: picker, vec: d.vec, pos_text: d.pos_text, neg_text: d.neg_text })
                    }
                    className="!px-3 text-xs"
                  >
                    {label(d.name)}
                  </PopButton>
                ))}
              </div>
            ) : directionsError ? (
              <p role="alert" className="text-xs text-white/70">Directions unavailable: {directionsError}</p>
            ) : (
              <div className="shimmer h-11 border border-white/10" />
            )}
            <form
              className="flex gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                addText(picker);
              }}
            >
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={200}
                aria-label="Free text direction"
                placeholder="or type your own…"
                className="min-h-11 w-full min-w-0 border border-white/30 bg-[#050505] px-3 text-base outline-none focus:border-white"
              />
              <PopButton type="submit" disabled={embedding} className="shrink-0 text-xs">
                {embedding ? "…" : "add"}
              </PopButton>
            </form>
            {addError && <p role="alert" className="text-xs text-white/70">{addError}</p>}
          </div>
        )}

        {chips.length > 0 && (
          <ul className="flex flex-col gap-3">
            {chips.map((c) => (
              <li key={c.label} className="anim-fade flex items-center gap-3">
                <span
                  className={`w-32 shrink-0 truncate border border-white px-2 py-2 text-xs ${c.sign > 0 ? "bg-white text-black" : ""}`}
                  title={label(c.label)}
                >
                  {c.sign > 0 ? "+" : "−"} {label(c.label)}
                </span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={c.strength}
                  onChange={(e) => {
                    const strength = Number(e.target.value);
                    setChips((all) => all.map((o) => (o.label === c.label ? { ...o, strength } : o)));
                  }}
                  aria-label={`Strength of ${label(c.label)}`}
                  className="range min-w-0 flex-1"
                />
                <span className="w-8 shrink-0 text-xs text-white/60">{c.strength.toFixed(2)}</span>
                <PopButton
                  onClick={() => setChips((all) => all.filter((o) => o.label !== c.label))}
                  aria-label={`Remove ${label(c.label)}`}
                  className="shrink-0 !px-0"
                >
                  ✕
                </PopButton>
              </li>
            ))}
          </ul>
        )}

        <PopButton
          onClick={run}
          disabled={busy || !chips.length}
          className="text-sm disabled:pointer-events-none disabled:opacity-40"
        >
          {busy ? "Rewriting…" : "Rewrite"}
        </PopButton>

        <div ref={out} aria-live="polite" className="flex flex-col gap-4">
          {busy && !result && (
            <div role="status" aria-label="Rewriting" className="shimmer relative h-40 overflow-hidden border border-white/20">
              <AsciiVideo name="rewrite" className="absolute inset-0 size-full motion-reduce:hidden" />
            </div>
          )}
          {error && (
            <p role="alert" className="text-xs text-white/70">
              {/declined/i.test(error) ? "Rewrite declined, try another chip" : `Rewrite failed: ${error}`}
            </p>
          )}
          {result && (
            <>
              <div data-testid="rewrite-result" className="anim-fade border border-white/40 p-3">
                <h4 className="text-xs font-bold">Synthetic rewrite by Claude Haiku</h4>
                <p className="text-[10px] text-white/40">{result.model}</p>
                <p className="mb-2 text-xs text-white/60">{result.used}</p>
                <p className="text-sm break-words whitespace-pre-wrap">{result.text}</p>
              </div>
              {result.tones ? (
                <BeforeAfter tones={result.tones} />
              ) : result.toneError ? (
                <p role="alert" className="text-xs text-white/70">Could not score the rewrite: {result.toneError}</p>
              ) : (
                <div className="shimmer h-32 border border-white/10" />
              )}
            </>
          )}
        </div>
      </Scrollable>
    </Popup>
  );
}

/** Paired bars around zero, on one shared scale; biggest changes first. */
function BeforeAfter({ tones }: { tones: Tone[] }) {
  const max = Math.max(0.01, ...tones.flatMap((t) => [Math.abs(t.before), Math.abs(t.after)]));
  const bar = (value: number, color: string) => (
    <div aria-hidden className="relative h-1.5 bg-white/10">
      <span
        className={`absolute inset-y-0 ${value >= 0 ? "left-1/2" : "right-1/2"} ${color}`}
        style={{ width: `${(50 * Math.abs(value)) / max}%` }}
      />
      <span className="absolute inset-y-0 left-1/2 w-px bg-white/60" />
    </div>
  );

  return (
    <section data-testid="before-after" className="anim-fade">
      <h4 className="text-xs font-bold">before / after</h4>
      <p className="mb-2 text-[10px] text-white/50">gray: original · white: rewrite · number: change in score</p>
      <ul className="flex flex-col gap-3 text-xs">
        {tones.map((t) => {
          const delta = t.after - t.before;
          return (
            <li key={t.name} className="flex flex-col gap-1">
              <div className="flex justify-between gap-3">
                <span className="truncate">{label(t.name)}</span>
                <span className="shrink-0">
                  {delta >= 0 ? "+" : "−"}
                  {Math.abs(delta).toFixed(3)}
                </span>
              </div>
              {bar(t.before, "bg-gray-500")}
              {bar(t.after, "bg-white")}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
