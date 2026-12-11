import { Fragment } from "react";
import BrandLogo, { type Brand } from "./BrandLogo";
import "./workflow.css";

type Step = { title: string; text: string; brands: Brand[] };

const steps: Step[] = [
  {
    title: "Embed the emails",
    text: "Each email becomes a list of 384 numbers that captures its meaning, made by gte-small in a Supabase Edge Function and stored in pgvector.",
    brands: ["supabase", "huggingface"],
  },
  {
    title: "Search by vibes",
    text: "Add keyword and vector chips, and the database re-ranks every email using fast vector search (HNSW) plus full-text search.",
    brands: ["supabase", "postgresql"],
  },
  {
    title: "See the map",
    text: "Every email is a dot on a UMAP map, grouped into 12 topic clusters, and matches light up.",
    brands: [],
  },
  {
    title: "Open an email",
    text: "Click a result to open the email, with its vector shown in 3D and as tone scores.",
    brands: ["threedotjs"],
  },
  {
    title: "Manipulate",
    text: "Add + Vector or − Vector chips and Claude Haiku rewrites the email to match; the rewrite is synthetic, with before and after scores.",
    brands: ["anthropic"],
  },
  {
    title: "Analyze vector in database",
    text: "SQL functions count how often this kind of email appears each week, find echoes and companions, and Claude Haiku writes a short analyst note.",
    brands: ["supabase", "postgresql", "anthropic"],
  },
];

function DownArrow() {
  return (
    <div aria-hidden className="wf-arrow">
      <svg viewBox="0 0 24 36" aria-hidden focusable="false">
        <line className="wf-line" pathLength={1} x1="12" y1="2" x2="12" y2="27" />
        <polygon className="wf-head" points="6,26 18,26 12,34" />
      </svg>
    </div>
  );
}

export default function Steps() {
  return (
    <section className="mb-8 border border-white bg-[#050505]/90 p-4 sm:p-6" aria-labelledby="steps-title">
      <h2 id="steps-title" className="mb-4 text-lg font-bold">
        How it works
      </h2>
      <ol className="flex flex-col">
        {steps.map((s, i) => (
          <Fragment key={s.title}>
            <li className="border border-white bg-[#050505] p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-baseline gap-3">
                  <span className="text-sm text-white/50">{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="text-base font-bold">{s.title}</h3>
                </div>
                {s.brands.length > 0 && (
                  <span className="flex shrink-0 gap-2 pt-0.5">
                    {s.brands.map((b) => (
                      <BrandLogo key={b} brand={b} size={20} />
                    ))}
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm leading-6 text-white/75 sm:pl-8">{s.text}</p>
            </li>
            {i < steps.length - 1 && <DownArrow />}
          </Fragment>
        ))}
      </ol>
    </section>
  );
}
