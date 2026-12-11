"use client";

import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import PopButton from "@/components/PopButton";
import { Scrollable } from "@/components/ScrollIndicator";
import { analyze, itemEchoes, itemFreq, senderCompanions, type Item } from "@/lib/api";
import { formatDate } from "@/lib/format";
import Popup from "./Popup";
import TrendChart, { weeklyStats } from "./TrendChart";

type Load<T> = { data: T | null; error: string | null; retry: () => void };

/** One independent request, run when `key` is set or changes; null waits. */
function useLoad<T>(key: string | null, run: () => Promise<T>): Load<T> {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const request = useEffectEvent(run);
  useEffect(() => {
    if (key === null) return;
    let live = true;
    request().then(
      (data) => live && setState({ data, error: null }),
      (e) => live && setState({ data: null, error: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      live = false;
    };
  }, [key, attempt]);
  const retry = () => {
    setState({ data: null, error: null });
    setAttempt((n) => n + 1);
  };
  return { ...state, retry };
}

function Section<T>({
  title,
  load,
  height,
  children,
}: {
  title: string;
  load: Load<T>;
  height: string;
  children: (data: T) => ReactNode;
}) {
  return (
    <section>
      <h3 className="mb-2 border-b border-black pb-1 text-sm font-bold">{title}</h3>
      {load.error ? (
        <div role="alert" className="flex items-center justify-between gap-3 text-xs">
          <span className="min-w-0 break-words">Could not load: {load.error}</span>
          <PopButton onClick={load.retry} className="btn-light shrink-0 text-xs">
            Retry
          </PopButton>
        </div>
      ) : load.data === null ? (
        <div className={`shimmer-light border border-black/10 ${height}`} />
      ) : (
        children(load.data)
      )}
    </section>
  );
}

// Notes are rate limited server side, so each stats payload is asked for once.
const notes = new Map<string, ReturnType<typeof analyze>>();

function note(json: string) {
  let pending = notes.get(json);
  if (!pending) {
    pending = analyze(JSON.parse(json));
    pending.catch(() => notes.delete(json));
    notes.set(json, pending);
  }
  return pending;
}

type Props = { item: Item; onOpen: (id: number) => void; onClose: () => void };

/** Full analysis of this email's own vector. Mount with key={item.id}. */
export default function Analysis({ item, onOpen, onClose }: Props) {
  const weeks = useLoad("weeks", () => itemFreq(item.id));
  const echoes = useLoad("echoes", () => itemEchoes(item.id));
  const people = useLoad("people", () => senderCompanions(item.id));

  const stats =
    weeks.data?.length && people.data
      ? JSON.stringify({
          subject: item.subject,
          sender: item.sender,
          date: item.sent_at,
          measure: "for each week, the share of that week's emails whose similarity to this email is in the top 5% of all emails (values are fractions, 0.05 = 5%)",
          ...weeklyStats(weeks.data),
          top_senders: people.data.slice(0, 3).map((p) => ({ sender: p.sender, emails: p.n })),
        })
      : null;
  const analysis = useLoad(stats, () => note(stats!));
  // The note needs both inputs; say so instead of waiting forever.
  const blocked = weeks.error || people.error || weeks.data?.length === 0;
  const empty = <p className="text-xs text-black/60">Nothing found.</p>;

  return (
    <Popup
      name="analysis"
      label="Vector analysis"
      light
      onClose={onClose}
      initial={(w) => ({ x: Math.max(0, (w - 720) / 2), y: 84 })}
      className="max-md:h-[85dvh] md:max-h-[calc(100dvh-7rem)] md:w-[720px]"
      title={
        <>
          <h2 className="text-sm font-bold">Vector analysis</h2>
          <p className="truncate text-xs text-black/60">{item.subject || "(no subject)"}</p>
        </>
      }
    >
      <Scrollable className="flex-auto" innerClassName="flex flex-col gap-6 overscroll-contain p-4 [&>*]:shrink-0">
        <Section title="How often this vector appears over time" load={weeks} height="h-64">
          {(rows) => (rows.length ? <TrendChart rows={rows} sentAt={item.sent_at} /> : empty)}
        </Section>

        <Section
          title="Analyst note · Claude Haiku"
          load={blocked ? { ...analysis, error: "needs the timeline and companions", retry: () => { weeks.retry(); people.retry(); } } : analysis}
          height="h-20"
        >
          {(out) => (
            <>
              <p className="text-sm leading-relaxed break-words">{out.note}</p>
              <p className="mt-1 text-[10px] text-black/50">{out.model}</p>
            </>
          )}
        </Section>

        <Section title="Echoes: nearest emails at other times" load={echoes} height="h-48">
          {(rows) =>
            rows.length ? (
              <ul className="flex flex-col gap-3">
                {rows.map((r) => (
                  <li key={r.id}>
                    <PopButton
                      onClick={() => onOpen(r.id)}
                      className="btn-light w-full flex-col !items-stretch gap-1 !px-3 text-left text-xs"
                    >
                      <span className="truncate font-bold">{r.subject || "(no subject)"}</span>
                      <span className="flex justify-between gap-3 text-black/60">
                        <span className="truncate">{r.sender}</span>
                        <span className="shrink-0">
                          {formatDate(r.sent_at)} · {r.similarity.toFixed(2)}
                        </span>
                      </span>
                    </PopButton>
                  </li>
                ))}
              </ul>
            ) : (
              empty
            )
          }
        </Section>

        <Section title="Companions: people this email clusters with" load={people} height="h-48">
          {(rows) => {
            if (!rows.length) return empty;
            const max = Math.max(1, ...rows.map((r) => r.n));
            return (
              <ul className="flex flex-col gap-3 text-xs">
                {rows.map((p) => (
                  <li key={p.sender}>
                    <div className="flex justify-between gap-3">
                      <span className="truncate font-bold">{p.sender}</span>
                      <span className="shrink-0">
                        {p.n} · avg {p.avg_similarity.toFixed(2)}
                      </span>
                    </div>
                    <div aria-hidden className="my-1 h-2 bg-black/10">
                      <span className="block h-full bg-black" style={{ width: `${(100 * p.n) / max}%` }} />
                    </div>
                    <p className="truncate text-black/60">{p.top_subject}</p>
                  </li>
                ))}
              </ul>
            );
          }}
        </Section>
      </Scrollable>
    </Popup>
  );
}
