import type { ReactNode } from "react";

function F({ children }: { children: ReactNode }) {
  return (
    <pre className="my-2 overflow-x-auto border border-white/15 px-3 py-2 text-xs sm:text-sm">
      <code>{children}</code>
    </pre>
  );
}

function Block({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <details open className="border border-white/40 bg-[#050505]/90">
      <summary className="flex min-h-11 cursor-pointer list-none items-baseline gap-3 px-4 py-3 text-base font-bold [&::-webkit-details-marker]:hidden">
        <span className="text-sm text-white/50">{String(n).padStart(2, "0")}</span>
        {title}
      </summary>
      <div className="space-y-2 border-t border-white/15 px-4 py-3 text-sm leading-6 text-white/75 [&_b]:text-white">
        {children}
      </div>
    </details>
  );
}

export default function UnderHood() {
  return (
    <section className="mb-8" aria-labelledby="hood-title">
      <h2 id="hood-title" className="mb-4 text-2xl font-bold">
        Under the hood
      </h2>
      <div className="flex flex-col gap-3">
        <Block n={1} title="Data">
          <p>
            <b>3,960 Enron emails</b> sent between Jan 3, 2000 and Feb 28, 2002: 540 from 2000, 3,120 from 2001 and 300
            from 2002, from 1,282 distinct senders.
          </p>
          <p>
            <b>Sampling:</b> monthly quotas weighted toward 2001 (260 per month in 2001, 45 per month in 2000, 150 per
            month in Jan–Feb 2002), drawn with a fixed seed.
          </p>
          <p>
            <b>Cleaning:</b> quoted replies and forwarded chains, signature blocks and leading Re:/Fw: prefixes are
            removed, whitespace is collapsed, and bodies are cut to 300 words. Dropped: emails under 12 words, bodies less
            than 60% letters, profane or explicit content, and duplicates.
          </p>
          <p>
            <b>Fields:</b> id, sender, recipients, subject, body, sent_at, the map coordinates x and y, a 384-d
            embedding, a generated full-text vector (subject + body, English), and the topic cluster.
          </p>
        </Block>

        <Block n={2} title="Embeddings">
          <p>
            <b>gte-small</b> turns each email (subject + body) into a <b>384-dimensional unit vector</b>. The corpus was
            embedded offline with mean pooling and normalization.
          </p>
          <F>e = embed(subject + body),  e ∈ ℝ³⁸⁴,  ‖e‖ = 1</F>
          <p>
            <b>Queries</b> are embedded live by the <code>embed</code> Edge Function using Supabase AI&apos;s built-in
            gte-small (<code>mean_pool: true, normalize: true</code>), so queries and emails share one model. Each call
            takes up to 16 texts, each cut to 2,000 characters.
          </p>
          <p>
            <b>Query cache:</b> results are stored in <code>query_cache</code>, so a repeated query skips the model.
          </p>
          <p>
            <b>Warm-up:</b> a pg_cron job (<code>*/5 * * * *</code>) calls the function every 5 minutes through pg_net,
            so searches rarely hit a cold start.
          </p>
        </Block>

        <Block n={3} title="Index and search">
          <p>
            <b>Index:</b> an HNSW index on the embeddings with <code>vector_ip_ops</code>. Because every vector is unit
            length, the inner product equals cosine similarity. Full-text search uses a generated{" "}
            <code>tsvector</code> with a GIN index.
          </p>
          <p>
            <b>Vector chips:</b> each chip is embedded and the vectors are averaged, then normalized:
          </p>
          <F>q = normalize(Σ embed(vector chip))</F>
          <p>
            <b>Keyword chips</b> are combined with AND. An email must match every keyword chip:
          </p>
          <F>tq = websearch_to_tsquery(kw₁) &amp; websearch_to_tsquery(kw₂) &amp; …</F>
          <p>
            <b>search_chips</b> keeps only emails matching <code>tq</code> (all emails if there are no keywords). It
            orders them by <code>embedding &lt;#&gt; q</code> when there is a vector query, otherwise by{" "}
            <code>ts_rank_cd</code>, and returns the top <b>k = 20</b>. Keyword chips therefore filter, and the vector
            ranks. Keyword hits are highlighted in the snippet with <code>ts_headline</code>.
          </p>
        </Block>

        <Block n={4} title="Map">
          <p>
            <b>UMAP</b> projects the 384-d embeddings to 2D with metric cosine, n_neighbors 30, min_dist 0.1 and
            random_state 42. The layout is then centered and scaled.
          </p>
          <p>
            <b>Radial compression:</b> the stored coordinates were compressed radially so that far-off islands of
            template emails do not squash the main mass. The original PCA coordinates are kept in{" "}
            <code>x_pca</code> and <code>y_pca</code>.
          </p>
          <p>
            <b>Clusters:</b> k-means with k = 12 and random_state 42 on the 2D layout. Each cluster is labeled from its
            most distinctive TF-IDF terms: the cluster&apos;s mean TF-IDF minus half the mean of all other emails. Labels
            include &quot;california power and ferc&quot;, &quot;office life and social&quot; and &quot;contracts and
            credit&quot;.
          </p>
        </Block>

        <Block n={5} title="Tone directions">
          <p>
            A direction is the normalized difference between the embeddings of a positive and a negative phrase. An
            email&apos;s score on it is a dot product:
          </p>
          <F>d = normalize(embed(pos) − embed(neg)),   score(e, d) = e · d</F>
          <p>
            <code>item_scores</code> also returns the z-score against the corpus and the percentile. There are{" "}
            <b>20 directions</b>. Examples: nervous (&quot;a nervous email&quot; vs &quot;a calm email&quot;), urgent,
            confident, optimistic, and california crisis (&quot;an email about California energy prices and
            blackouts&quot; vs &quot;an email about holiday plans&quot;). 18 are phrase pairs. 2 (bankruptcy and public
            anger) were learned from groups of emails instead.
          </p>
        </Block>

        <Block n={6} title="Manipulate">
          <p>
            Each chip is a direction, from a preset or from a typed phrase compared with &quot;a neutral business
            email&quot;. With sign sᵢ ∈ {"{+1, −1}"} and strength αᵢ, the email vector v becomes:
          </p>
          <F>v&apos; = normalize(v + Σᵢ sᵢ · αᵢ · dᵢ),   αᵢ ∈ [0.1, 1] (step 0.05, default 0.6)</F>
          <p>
            The 2 nearest real emails to v&apos; are sent along as style and fact grounding.
          </p>
          <p>
            <b>Rewrite:</b> Claude Haiku (<code>claude-haiku-5-5</code>, max 500 output tokens) is asked to move the
            email toward every + criterion and away from every − criterion, in proportion to strength, and to keep it a
            plausible 2001 business email under 250 words.
          </p>
          <p>
            <b>Measured shift:</b> the rewrite is embedded again with the original subject, and before/after scores{" "}
            <code>e · d</code> are compared on every tone direction. The result is labeled &quot;Synthetic rewrite by
            Claude Haiku&quot;.
          </p>
          <p>
            <b>Limits:</b> 60 requests per IP per 10 minutes, request bodies up to 32,000 characters, at most 8 chips per rewrite, and the function uses at most 6 grounding neighbors.
          </p>
        </Block>

        <Block n={7} title="Analyze vector in database">
          <p>
            <b>Weekly frequency</b> (<code>item_freq</code>): the threshold T is the 95th percentile of similarity to
            this email across all emails. For each week, the chart shows the share of that week&apos;s emails at or above
            T:
          </p>
          <F>share(w) = |{"{"} e in week w : e · v ≥ T {"}"}| / |week w|,   T = 95th percentile of all similarities</F>
          <p>
            The bold line is a 5-week centered average weighted by weekly email count. Weeks with fewer than 3 emails
            are left out. Event lines mark Aug 14, 2001 (Skilling resigns), Oct 16, 2001 (Q3 loss) and Dec 2, 2001
            (bankruptcy).
          </p>
          <p>
            <b>Echoes</b> (<code>item_echoes</code>): the 8 emails most similar to this one that were sent more than 14
            days earlier or later.
          </p>
          <p>
            <b>Companions</b> (<code>sender_companions</code>): among the 150 nearest emails, senders are ranked by
            count × average similarity, and the top 8 are returned.
          </p>
          <p>
            <b>Analyst note:</b> Claude Haiku gets the subject, sender, date, a description of the measure, the peak and
            trough weeks, the email-weighted means before and after Oct 16, 2001, and the top 3 companion senders. It
            answers in exactly two plain-English sentences, at most 60 words (max 160 output tokens).
          </p>
        </Block>

        <Block n={8} title="Security">
          <p>
            <b>Row Level Security</b> is enabled on every table. items, directions, pca_basis and map_clusters have
            SELECT-only policies for anon, and query_cache has no anon policy.
          </p>
          <p>
            <b>Client:</b> the browser only holds the publishable key. Writes happen only inside Edge Functions, which use
            the service role for the cache.
          </p>
          <p>
            <b>Anthropic key:</b> stored only as the Edge Function secret <code>ANTHROPIC_API_KEY</code> and never sent
            to the client.
          </p>
        </Block>

        <Block n={9} title="Limitations">
          <ul className="list-disc space-y-1 pl-5">
            <li>The data is a 3,960-email subset, not the full Enron corpus of roughly 500,000 emails, and it is weighted toward 2001.</li>
            <li>The map is a UMAP projection of 384-d vectors, so 2D distances only approximate distances in meaning.</li>
            <li>Weekly shifts are small, and a rise or fall in the timeline is not evidence of cause.</li>
            <li>Rewrites can invent details. They are synthetic text, not real emails.</li>
            <li>Tone directions come from hand-chosen phrase pairs, so their scores depend on that wording.</li>
          </ul>
        </Block>
      </div>
    </section>
  );
}
