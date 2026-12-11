import AsciiVideo from "@/components/AsciiVideo";
import Steps from "@/components/methodology/Steps";
import UnderHood from "@/components/methodology/UnderHood";
import { BuiltWith } from "@/components/methodology/Workflow";

const supabase: [string, string][] = [
  ["pgvector + HNSW", "stores every email's vector and finds the closest ones fast."],
  ["Postgres full-text search", "matches keyword chips, combined with vector search."],
  ["SQL functions", "run the search and the analysis inside the database."],
  ["Edge Functions", "use built-in gte-small to turn text into vectors."],
  ["Edge Function secrets", "keep the Claude API key off the browser."],
  ["Row Level Security", "the publishable key can only read data."],
  ["pg_cron + pg_net", "keep the embedding function warm so searches start fast."],
];

export default function Methodology() {
  return (
    <main className="mx-auto w-full max-w-[720px] flex-1 px-4 py-8">
      <div aria-hidden className="fixed inset-0 -z-10">
        <AsciiVideo name="library" poster="/ascii/library.jpg" opacity={0.5} className="absolute inset-0 size-full motion-reduce:hidden" />
        <div className="absolute inset-0 bg-[#050505]/50" />
      </div>
      <h1 className="mb-8 text-3xl font-bold">Methodology</h1>
      <section className="mb-8 border border-white bg-[#050505]/90 p-4 sm:p-6">
        <h2 className="mb-3 text-lg font-bold">Built on Supabase</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm leading-6 text-white/75">
          {supabase.map(([k, v]) => (
            <li key={k}>
              <b className="text-white">{k}</b>: {v}
            </li>
          ))}
        </ul>
      </section>
      <Steps />
      <UnderHood />
      <BuiltWith />
    </main>
  );
}
