"use client";

import { useState } from "react";
import PopButton from "@/components/PopButton";

export type ChipType = "kw" | "vec";
export type Chips = Record<ChipType, string[]>;

type Props = {
  chips: Chips;
  onAdd: (type: ChipType, term: string) => void;
  onRemove: (type: ChipType, term: string) => void;
};

const KINDS = [
  { type: "kw", label: "Keyword Search", placeholder: "keyword…" },
  { type: "vec", label: "Vector Search", placeholder: "meaning…" },
] as const;

export default function ChipBar({ chips, onAdd, onRemove }: Props) {
  return (
    <div className="relative z-10 grid shrink-0 grid-cols-2 items-start gap-x-2 border-b border-white/10 bg-[#050505]/90 px-2 py-1 md:flex md:flex-wrap md:gap-x-4">
      {KINDS.map(({ type, label, placeholder }) => (
        <div key={type} className="contents md:flex md:max-w-full md:min-w-0 md:items-center md:gap-1">
          <MorphBox
            label={label}
            placeholder={placeholder}
            onAdd={(term) => onAdd(type, term)}
          />
          <ul
            aria-label={`${label} terms`}
            className="order-2 col-span-2 flex min-w-0 flex-wrap gap-2 p-1.5 empty:hidden md:flex-nowrap md:gap-3 md:overflow-x-auto"
          >
            {chips[type].map((term) => (
              <li
                key={term}
                className={`anim-fade flex max-w-full shrink-0 items-center border border-white pl-3 text-sm whitespace-nowrap ${
                  type === "kw" ? "bg-white text-black" : "bg-[#050505] text-white"
                }`}
              >
                <span className="mr-1 opacity-60">{type}:</span>
                <span className="mr-2 min-w-0 max-w-48 truncate">{term}</span>
                <PopButton
                  onClick={() => onRemove(type, term)}
                  aria-label={`Remove ${label.split(" ")[0].toLowerCase()} ${term}`}
                  className={`shrink-0 !border-0 !bg-transparent !px-0 hover:!shadow-none ${type === "kw" ? "!text-black" : "!text-white"}`}
                >
                  ×
                </PopButton>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** A button that morphs into a text input; Enter submits and keeps it open. */
function MorphBox({
  label,
  placeholder,
  onAdd,
}: {
  label: string;
  placeholder: string;
  onAdd: (term: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");

  return (
    <div
      className={`order-1 shrink-0 p-1.5 transition-[width] duration-200 ease-out motion-reduce:transition-none ${
        open ? "w-full md:w-72" : "w-full md:w-44"
      }`}
    >
      {open ? (
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              const term = value.trim();
              if (term) onAdd(term);
              setValue("");
            } else if (e.key === "Escape") {
              // Don't also close an open email.
              e.stopPropagation();
              if (value) setValue("");
              else setOpen(false);
            }
          }}
          onBlur={() => {
            if (!value.trim()) {
              setValue("");
              setOpen(false);
            }
          }}
          enterKeyHint="search"
          aria-label={label}
          placeholder={placeholder}
          className="block h-11 w-full min-w-0 border border-white/50 bg-[#050505] px-3 text-base outline-none focus:-translate-x-1 focus:-translate-y-1 focus:border-white focus:shadow-[6px_6px_0_0_#fff] motion-reduce:focus:translate-none"
        />
      ) : (
        <PopButton
          onClick={() => setOpen(true)}
          className="w-full text-sm whitespace-nowrap"
        >
          {label}
        </PopButton>
      )}
    </div>
  );
}
