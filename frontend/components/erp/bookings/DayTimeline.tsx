"use client";

import {
  DAY_END_MIN,
  DAY_START_MIN,
  SLOT_COUNT,
  SLOT_MINUTES,
  formatMinutes,
  slotMissesLeadTime,
} from "@/lib/bookings";
import { cn } from "@/lib/utils";

export type TimelineRow = {
  id: string;
  title: string;
  subtitle: string;
  tags: Array<{ label: string; projector?: boolean }>;
  disabled?: boolean;
  /** Hours of notice required before the slot start. Null locks every slot. */
  leadHours: number | null;
  /** Building label. Consecutive rows with the same label share one tinted group. */
  group?: string;
};

export type TimelineBlock = {
  id: string;
  rowId: string;
  startMin: number;
  endMin: number;
  label: string;
  detail: string;
  mine: boolean;
};

export type TimeSelection = {
  startMin: number;
  endMin: number;
  rowIds: string[];
};

function spanStyle(startMin: number, endMin: number) {
  const total = DAY_END_MIN - DAY_START_MIN;
  const left = ((Math.max(startMin, DAY_START_MIN) - DAY_START_MIN) / total) * 100;
  const right = ((Math.min(endMin, DAY_END_MIN) - DAY_START_MIN) / total) * 100;
  return { left: `${left}%`, width: `${Math.max(right - left, 1.5)}%` };
}

const HOURS = Array.from({ length: (DAY_END_MIN - DAY_START_MIN) / 60 }, (_, index) => DAY_START_MIN / 60 + index);

const GROUP_TINTS = [
  "bg-sky-100 ring-1 ring-sky-200 dark:bg-sky-950/50 dark:ring-sky-800/70",
  "bg-[#f4b700]/15 ring-1 ring-[#f4b700]/25 dark:bg-[#f4b700]/10 dark:ring-[#f4b700]/20",
] as const;

function rowGroups(rows: TimelineRow[]) {
  const groups: Array<{ key: string; label: string | null; rows: TimelineRow[] }> = [];
  for (const row of rows) {
    const label = row.group ?? null;
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.rows.push(row);
    else groups.push({ key: `${label ?? "all"}-${groups.length}`, label, rows: [row] });
  }
  return groups;
}

export function SelectionSummary({
  selection,
  notice,
  bookDisabled,
  onBook,
  onClear,
  className,
}: {
  selection: TimeSelection | null;
  notice?: string | null;
  bookDisabled?: boolean;
  onBook: () => void;
  onClear: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-11 shrink-0 items-center justify-between gap-3 rounded-xl border px-3 py-2",
        selection
          ? "border-gold/40 bg-gold/10 dark:border-gold/30 dark:bg-gold/10"
          : "border-slate-200/80 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-900/40",
        className,
      )}
    >
      <div className="min-w-0">
        <p
          className={cn(
            "font-sans text-sm",
            selection ? "font-bold text-slate-900 dark:text-slate-100" : "font-medium text-slate-500 dark:text-slate-400",
          )}
        >
          {selection
            ? `Selected: ${formatMinutes(selection.startMin)} – ${formatMinutes(selection.endMin)}`
            : bookDisabled
              ? "Booking closed for this day"
              : "Select a time slot"}
        </p>
        {notice && (
          <p className="mt-0.5 text-xs text-rose-700 dark:text-rose-300">{notice}</p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onBook}
          disabled={!selection || bookDisabled}
          tabIndex={selection && !bookDisabled ? 0 : -1}
          aria-hidden={!selection}
          aria-disabled={Boolean(selection && bookDisabled)}
          className={cn(
            "btn-primary h-8 cursor-pointer rounded-lg px-3 text-xs font-medium shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100 disabled:active:scale-100",
            !selection && "invisible",
          )}
        >
          Book
        </button>
        <button
          type="button"
          onClick={onClear}
          disabled={!selection}
          tabIndex={selection ? 0 : -1}
          aria-hidden={!selection}
          className={cn(
            "cursor-pointer rounded-lg border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-default dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200",
            !selection && "invisible",
          )}
        >
          Clear selection
        </button>
      </div>
    </div>
  );
}

export function DayTimeline({
  date,
  now,
  rows,
  blocks,
  selection,
  onSelectRange,
  onToggleRow,
  onClear,
  onBlockClick,
  emptyLabel,
  /** HR holiday (or similar) closed the whole day for new bookings. */
  bookingClosed = false,
  className,
}: {
  date: string;
  now: number;
  rows: TimelineRow[];
  blocks: TimelineBlock[];
  selection: TimeSelection | null;
  onSelectRange: (rowId: string, startMin: number, endMin: number) => void;
  onToggleRow: (rowId: string) => void;
  onClear: () => void;
  onBlockClick: (blockId: string) => void;
  emptyLabel: string;
  bookingClosed?: boolean;
  className?: string;
}) {
  const closed = (row: TimelineRow, slotStart: number) =>
    bookingClosed ||
    Boolean(row.disabled) ||
    row.leadHours == null ||
    slotMissesLeadTime(date, slotStart, row.leadHours, new Date(now));

  const chooseSlot = (row: TimelineRow, slotStart: number) => {
    if (closed(row, slotStart)) return;
    if (
      selection &&
      selection.rowIds.includes(row.id) &&
      slotStart >= selection.startMin &&
      slotStart < selection.endMin
    ) {
      onClear();
      return;
    }
    if (selection?.rowIds.includes(row.id)) {
      const startMin = Math.min(selection.startMin, slotStart);
      if (closed(row, startMin)) return;
      const endMin = Math.max(selection.endMin, slotStart + SLOT_MINUTES);
      onSelectRange(row.id, startMin, endMin);
      return;
    }
    onSelectRange(row.id, slotStart, slotStart + SLOT_MINUTES);
  };

  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-600 dark:text-slate-400">
        {emptyLabel}
      </p>
    );
  }

  const groups = rowGroups(rows);
  const grouped = groups.some((group) => group.label);
  let tintIndex = 0;

  return (
    <div
      className={cn(
        "custom-scrollbar overflow-auto",
        className,
      )}
    >
      {/* One scrollport for x + y so sticky time labels stay aligned with columns. */}
      <div className="min-w-[760px] select-none">
        <div
          className={cn(
            "sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 pb-1 backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900/95",
            grouped && "px-2",
          )}
        >
          <div className="grid grid-cols-[10.5rem_minmax(0,1fr)] gap-2">
            <div aria-hidden className="px-1 pt-1 text-[10px] font-medium text-slate-400 dark:text-slate-500">
              Room
            </div>
            <div
              className="grid"
              style={{ gridTemplateColumns: `repeat(${HOURS.length}, minmax(0, 1fr))` }}
            >
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  className="border-l border-slate-200/80 px-1 pb-1 pt-1 text-[10px] font-medium text-slate-500 dark:border-slate-700 dark:text-slate-400"
                >
                  {formatMinutes(hour * 60).replace(":00", "")}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className={cn("space-y-3 pt-2", grouped && "px-0")}>
          {groups.map((group) => {
            const tint = group.label ? GROUP_TINTS[tintIndex++ % GROUP_TINTS.length] : null;
            return (
              <section
                key={group.key}
                className={cn("space-y-1.5", tint && "rounded-2xl px-2 py-2", tint)}
              >
                {group.label && (
                  <p className="px-1 text-[11px] font-bold tracking-wide text-slate-600 dark:text-slate-300">
                    {group.label}
                  </p>
                )}
                {group.rows.map((row) => {
            const rowBlocks = blocks.filter((block) => block.rowId === row.id);
            const selected = selection?.rowIds.includes(row.id) ?? false;
            const highlight = selected && selection ? { startMin: selection.startMin, endMin: selection.endMin } : null;

            return (
              <div key={row.id} className="grid grid-cols-[10.5rem_minmax(0,1fr)] items-stretch gap-2">
                <button
                  type="button"
                  disabled={row.disabled || !selection}
                  onClick={() => onToggleRow(row.id)}
                  className={cn(
                    "rounded-xl border px-2.5 py-2 text-left transition-colors",
                    selected
                      ? "border-gold/70 bg-gold/15 dark:border-gold/50 dark:bg-gold/10"
                      : "border-slate-200/80 bg-white/80 dark:border-slate-700 dark:bg-slate-900/50",
                    row.disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-steel/40",
                  )}
                >
                  <span className="block truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                    {row.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] text-slate-500 dark:text-slate-400">
                    {row.subtitle}
                  </span>
                  {row.tags.length > 0 && (
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {row.tags.map((tag) => (
                        <span
                          key={tag.label}
                          className={cn(
                            "rounded-full border px-1.5 py-0.5 text-[10px] font-medium",
                            tag.projector
                              ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                              : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
                          )}
                        >
                          {tag.projector ? "🖥️ " : ""}
                          {tag.label}
                        </span>
                      ))}
                    </span>
                  )}
                </button>

                <div
                  className={cn(
                    "relative h-full min-h-[3.25rem] overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-900/40",
                    row.disabled && "opacity-50",
                  )}
                >
                  <div
                    className="absolute inset-0 grid"
                    style={{ gridTemplateColumns: `repeat(${SLOT_COUNT}, minmax(0, 1fr))` }}
                  >
                    {Array.from({ length: SLOT_COUNT }, (_, index) => {
                      const start = DAY_START_MIN + index * SLOT_MINUTES;
                      const locked = closed(row, start);
                      const active =
                        !locked &&
                        highlight !== null &&
                        start >= highlight.startMin &&
                        start < highlight.endMin;
                      return (
                        <button
                          key={start}
                          type="button"
                          disabled={locked}
                          aria-label={`${row.title} ${formatMinutes(start)}`}
                          aria-pressed={active}
                          onClick={() => chooseSlot(row, start)}
                          className={cn(
                            "border-l border-slate-200/70 dark:border-slate-700/80",
                            locked
                              ? "cursor-not-allowed bg-slate-200/80 dark:bg-slate-800/80"
                              : "cursor-pointer",
                            !locked && index % 2 === 0 && "bg-white/40 dark:bg-white/[0.02]",
                            active && "bg-gold/25 dark:bg-gold/15",
                          )}
                        />
                      );
                    })}
                  </div>
                  {rowBlocks.map((block) => (
                    <button
                      key={block.id}
                      type="button"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() => onBlockClick(block.id)}
                      className={cn(
                        "absolute top-1 bottom-1 z-10 truncate rounded-lg px-1.5 text-left text-[10px] font-medium shadow-sm cursor-pointer",
                        block.mine
                          ? "bg-navy text-gold dark:bg-slate-100 dark:text-navy"
                          : "bg-steel text-white dark:bg-blue-900/80 dark:text-slate-100",
                      )}
                      style={spanStyle(block.startMin, block.endMin)}
                      title={`${block.label} · ${block.detail}`}
                    >
                      <span className="block truncate">{block.label}</span>
                      <span className="block truncate opacity-80">{block.detail}</span>
                    </button>
                  ))}
                </div>
              </div>
                );
                })}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
