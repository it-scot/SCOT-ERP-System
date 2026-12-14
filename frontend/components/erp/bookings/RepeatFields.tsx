"use client";

import { MAX_OCCURRENCES, type RecurrenceRule } from "@/lib/bookings";

/** Repeat checkbox with the weekly / biweekly choice and how many times. */
export function RepeatFields({
  recurring,
  rule,
  countText,
  countValid,
  onRecurring,
  onRule,
  onCountText,
}: {
  recurring: boolean;
  rule: RecurrenceRule;
  countText: string;
  countValid: boolean;
  onRecurring: (value: boolean) => void;
  onRule: (value: RecurrenceRule) => void;
  onCountText: (value: string) => void;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={recurring}
            onChange={(event) => onRecurring(event.target.checked)}
            className="size-3.5 accent-[#071b3c]"
          />
          Repeat
        </label>
        {recurring && (
          <>
            <select
              value={rule}
              onChange={(event) => onRule(event.target.value as RecurrenceRule)}
              aria-label="Repeat pattern"
              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-600 dark:bg-slate-900"
            >
              <option value="WEEKLY">Weekly</option>
              <option value="BIWEEKLY">Biweekly</option>
            </select>
            <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              Times
              <input
                type="number"
                min={2}
                max={MAX_OCCURRENCES}
                value={countText}
                onChange={(event) => onCountText(event.target.value)}
                className="h-8 w-16 rounded-lg border border-slate-200 bg-white px-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>
          </>
        )}
      </div>
      {recurring && !countValid && (
        <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">Enter 2 to {MAX_OCCURRENCES} occurrences.</p>
      )}
    </div>
  );
}
