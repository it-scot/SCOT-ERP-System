"use client";

import { X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

export type PersonOption = {
  id: string;
  name: string;
  hint: string;
};

/** Searchable multi-select that stays inside the dialog (no floating popover). */
export function MultiPersonSelect({
  options,
  value,
  onChange,
  label,
  loading = false,
  error = false,
  emptyMessage = "No available colleagues in your department for this slot.",
}: {
  options: PersonOption[];
  value: string[];
  onChange: (next: string[]) => void;
  label?: ReactNode | null;
  loading?: boolean;
  error?: boolean;
  emptyMessage?: string;
}) {
  const [query, setQuery] = useState("");

  const selected = useMemo(
    () => value.map((id) => options.find((option) => option.id === id)).filter((option): option is PersonOption => Boolean(option)),
    [options, value],
  );
  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return options.filter(
      (option) =>
        !needle || option.name.toLowerCase().includes(needle) || option.hint.toLowerCase().includes(needle),
    );
  }, [options, query]);

  const toggle = (id: string) => {
    onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id]);
  };

  return (
    <div>
      {label != null && (
        <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{label}</p>
      )}
      <div className="mt-1 flex min-h-8 flex-wrap gap-1.5">
        {selected.length === 0 && (
          <span className="text-xs text-slate-500 dark:text-slate-400">Choose at least one person.</span>
        )}
        {selected.map((person) => (
          <span
            key={person.id}
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 py-0.5 pr-1 pl-2.5 text-xs text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
          >
            {person.name}
            <button
              type="button"
              aria-label={`Remove ${person.name}`}
              onClick={() => toggle(person.id)}
              className="grid size-4 cursor-pointer place-items-center rounded-full hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
      </div>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search people"
        aria-label="Search people"
        className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-steel dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
      />
      <ul className="mt-1.5 max-h-36 overflow-y-auto rounded-lg border border-slate-200/80 dark:border-slate-700">
        {loading && <li className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">Loading people…</li>}
        {error && <li className="px-3 py-2 text-xs text-rose-700 dark:text-rose-300">People could not be loaded.</li>}
        {!loading && !error && matches.length === 0 && (
          <li className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
            {options.length === 0 ? emptyMessage : "No one matches that search."}
          </li>
        )}
        {matches.map((person) => (
          <li key={person.id}>
            <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70">
              <input
                type="checkbox"
                checked={value.includes(person.id)}
                onChange={() => toggle(person.id)}
                className="size-3.5 accent-[#071b3c]"
              />
              <span className="min-w-0 flex-1 truncate">{person.name}</span>
              {person.hint && (
                <span className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">{person.hint}</span>
              )}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
