import { supabase, SUPABASE_KEY, SUPABASE_URL } from "./supabase";
import type { Vec } from "./vec";

export type MapPoint = { id: number; x: number; y: number; sent_at: string };
export type MapCluster = { id: number; label: string; cx: number; cy: number; n: number };

export type Hit = {
  id: number;
  sender: string | null;
  subject: string | null;
  sent_at: string | null;
  x: number;
  y: number;
  snippet: string | null;
};
export type SearchHit = Hit & { score: number };
export type MatchHit = Hit & { similarity: number };
export type ChipHit = Hit & {
  /** Snippet with keyword hits wrapped in <<…>>; null without keywords. */
  headline: string | null;
  similarity: number | null;
  rank: number | null;
};

export type Item = {
  id: number;
  sender: string | null;
  recipients: string | null;
  subject: string | null;
  body: string | null;
  sent_at: string | null;
  x: number;
  y: number;
  embedding: Vec;
};

export type Direction = {
  id: number;
  name: string;
  pos_text: string;
  neg_text: string;
  vec: Vec;
};

export type ItemScore = {
  direction_id: number;
  name: string;
  score: number;
  z: number;
  pct: number;
};

export type RewriteInput = {
  text: string;
  subject?: string;
  chips: {
    label: string;
    sign: 1 | -1;
    strength: number;
    pos_text?: string;
    neg_text?: string;
  }[];
  neighbors: { subject: string; body: string }[];
};

// PostgREST returns vector columns as "[0.1,0.2,...]".
const parseVec = (v: string | Vec): Vec =>
  typeof v === "string" ? JSON.parse(v) : v;

function unwrap<T>({
  data,
  error,
}: {
  data: unknown;
  error: { message: string } | null;
}): T {
  if (error) throw new Error(error.message);
  return data as T;
}

async function callFunction<T>(
  name: string,
  body: object,
  timeoutMs: number,
): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    // Surface the function's own message, e.g. the rate limit.
    const out = await res.json().catch(() => null);
    throw new Error(out?.error ?? `${name} failed (${res.status})`);
  }
  return res.json();
}

export function embed(text: string): Promise<Vec>;
export function embed(texts: string[]): Promise<Vec[]>;
export async function embed(input: string | string[]): Promise<Vec | Vec[]> {
  const res = await callFunction<{ embedding?: Vec; embeddings?: Vec[] }>(
    "embed",
    typeof input === "string" ? { text: input } : { texts: input },
    8000,
  );
  const out = typeof input === "string" ? res.embedding : res.embeddings;
  if (!out) throw new Error("embed returned no vector");
  return out;
}

export async function searchItems(q: string, emb: Vec | null, k = 30) {
  return unwrap<SearchHit[]>(
    await supabase().rpc("search_items", {
      q,
      query_embedding: emb ? JSON.stringify(emb) : null,
      k,
    }),
  );
}

/** Keywords are ANDed; with an embedding, results are ranked by similarity. */
export async function searchChips(
  keywords: string[],
  emb: Vec | null,
  k = 20,
): Promise<ChipHit[]> {
  const rows = unwrap<ChipHit[]>(
    await supabase()
      .rpc("search_chips", {
        keywords,
        query_embedding: emb ? JSON.stringify(emb) : null,
        k,
      })
      .abortSignal(AbortSignal.timeout(10000)),
  );
  return rows.sort(
    (a, b) =>
      (b.similarity ?? -Infinity) - (a.similarity ?? -Infinity) ||
      (b.rank ?? 0) - (a.rank ?? 0),
  );
}

export async function matchItems(vec: Vec, k = 20) {
  return unwrap<MatchHit[]>(
    await supabase().rpc("match_items", {
      query_embedding: JSON.stringify(vec),
      k,
    }),
  );
}

export async function getItem(id: number): Promise<Item> {
  const row = unwrap<Omit<Item, "embedding"> & { embedding: string }>(
    await supabase()
      .from("items")
      .select("id,sender,recipients,subject,body,sent_at,x,y,embedding")
      .eq("id", id)
      .single(),
  );
  return { ...row, embedding: parseVec(row.embedding) };
}

export async function getDirections(): Promise<Direction[]> {
  const rows = unwrap<(Omit<Direction, "vec"> & { vec: string })[]>(
    await supabase()
      .from("directions")
      .select("id,name,pos_text,neg_text,vec")
      .order("id"),
  );
  return rows.map((r) => ({ ...r, vec: parseVec(r.vec) }));
}

export async function itemScores(id: number) {
  return unwrap<ItemScore[]>(
    await supabase().rpc("item_scores", { item_id: id }),
  );
}

export type TrendWeek = { week: string; avg_score: number; n: number; n_above: number };
export type Echo = {
  id: number;
  sender: string | null;
  subject: string | null;
  sent_at: string | null;
  similarity: number;
};
export type Companion = { sender: string; n: number; avg_similarity: number; top_subject: string | null };

const timeout = () => AbortSignal.timeout(20000);

export type FreqWeek = { week: string; share: number; n: number; n_match: number; threshold: number };

/** Weekly share of emails in the top 5% by similarity to this email, mapped onto the TrendWeek shape. */
export async function itemFreq(id: number): Promise<TrendWeek[]> {
  const rows = unwrap<FreqWeek[]>(
    await supabase().rpc("item_freq", { item_id: id, top_pct: 0.05 }).abortSignal(timeout()),
  );
  return rows.map((r) => ({ week: r.week, avg_score: r.share, n: r.n, n_above: r.n_match }));
}

export async function itemTrend(id: number) {
  return unwrap<TrendWeek[]>(
    await supabase().rpc("item_trend", { item_id: id }).abortSignal(timeout()),
  );
}

export async function itemEchoes(id: number, k = 8, minDays = 14) {
  return unwrap<Echo[]>(
    await supabase().rpc("item_echoes", { item_id: id, k, min_days: minDays }).abortSignal(timeout()),
  );
}

export async function senderCompanions(id: number, k = 8) {
  return unwrap<Companion[]>(
    await supabase().rpc("sender_companions", { item_id: id, k }).abortSignal(timeout()),
  );
}

// PostgREST caps rows per response, so page through the whole corpus.
export async function mapPoints(): Promise<MapPoint[]> {
  const page = 1000;
  const all: MapPoint[] = [];
  for (;;) {
    const rows = unwrap<MapPoint[]>(
      await supabase()
        .rpc("map_points")
        .order("id")
        .range(all.length, all.length + page - 1),
    );
    all.push(...rows);
    if (rows.length < page) return all;
  }
}

export const rewrite = (input: RewriteInput) =>
  callFunction<{ text: string; model: string }>(
    "rewrite",
    { mode: "rewrite", ...input },
    60000,
  );

export const analyze = (stats: object) =>
  callFunction<{ note: string; model: string }>(
    "rewrite",
    { mode: "analyze", stats },
    60000,
  );

/** Topic islands on the map: a label and a center per k-means cluster. */
export async function mapClusters(): Promise<MapCluster[]> {
  return unwrap<MapCluster[]>(
    await supabase().from("map_clusters").select("id,label,cx,cy,n").order("id").abortSignal(timeout()),
  );
}
