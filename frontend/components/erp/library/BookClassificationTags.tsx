"use client";

import { BookOpenText, ChevronRight, Layers, Tag } from "lucide-react";
import {
  getDeweyCategory,
  getDeweyTheme,
  splitDeweyLabel,
} from "@/lib/library-classification";
import { cn } from "@/lib/utils";

type BookClassificationTagsProps = {
  category: string;
  bookClass?: string | null;
  subClass?: string | null;
  /**
   * - "compact": single crisp row for Librarian list cards
   * - "card-category": single compact Category pill (top-right of Employee book cards)
   * - "card-trail": single-line sleek Class › Subclass strip (below author on Employee book cards)
   * - "hierarchy": full 3-step visual hierarchy cards (BookDetailDialog)
   * - "preview": live pill trail preview (BookFormDialog)
   */
  variant?: "compact" | "card-category" | "card-trail" | "hierarchy" | "preview";
  onSelectCategory?: (category: string) => void;
  onSelectClass?: (category: string, bookClass: string) => void;
  onSelectSubClass?: (
    category: string,
    bookClass: string | null,
    subClass: string,
  ) => void;
  className?: string;
};

/** Shortens verbose Dewey labels like "Electronics, Microelectronics & Circuits" -> "Electronics". */
function shortenDeweyTitle(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 22) return trimmed;
  const firstClause = trimmed.split(/[,:(]/)[0]?.trim();
  if (firstClause && firstClause.length >= 4 && firstClause.length <= 26) {
    return firstClause;
  }
  return trimmed;
}

export function BookClassificationTags({
  category,
  bookClass,
  subClass,
  variant = "compact",
  onSelectCategory,
  onSelectClass,
  onSelectSubClass,
  className,
}: BookClassificationTagsProps) {
  const def = getDeweyCategory(category);
  const theme = getDeweyTheme(category);
  const catParts = splitDeweyLabel(category);
  const classParts = splitDeweyLabel(bookClass);
  const subParts = splitDeweyLabel(subClass);

  const trimmedClass = bookClass?.trim() || null;
  const trimmedSub = subClass?.trim() || null;
  const shortCatTitle = def?.shortLabel ?? catParts.title ?? category;

  // ── 1. Compact Category Badge only (for top meta row on book cards) ──
  if (variant === "card-category") {
    const content = (
      <>
        {catParts.code ? (
          <span
            className={cn(
              "shrink-0 rounded px-1 py-px font-mono text-[9.5px] font-bold leading-tight",
              theme.codeBadge,
            )}
          >
            {catParts.code}
          </span>
        ) : (
          <BookOpenText className="size-2.5 shrink-0" />
        )}
        <span className="truncate">{shortCatTitle}</span>
      </>
    );

    const pillCls = cn(
      "inline-flex max-w-[68%] items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none transition-all",
      theme.badge,
      onSelectCategory &&
        "cursor-pointer hover:brightness-95 active:scale-[0.98] dark:hover:brightness-110",
      className,
    );

    return onSelectCategory ? (
      <button
        type="button"
        title={`Filter by ${category}`}
        onClick={(e) => {
          e.stopPropagation();
          onSelectCategory(category);
        }}
        className={pillCls}
      >
        {content}
      </button>
    ) : (
      <span title={category} className={pillCls}>
        {content}
      </span>
    );
  }

  // ── 2. Single-line Class › Subclass Short Strip (below author on book cards) ──
  if (variant === "card-trail") {
    if (!trimmedClass && !trimmedSub) return null;

    const shortClass = shortenDeweyTitle(classParts.title || trimmedClass || "");
    const shortSub = shortenDeweyTitle(subParts.title || trimmedSub || "");

    return (
      <div
        className={cn(
          "flex min-w-0 items-center gap-1 rounded-lg border border-slate-200/75 bg-slate-50/85 px-2 py-1 text-[10.5px] leading-none dark:border-border/70 dark:bg-muted/45",
          className,
        )}
      >
        {trimmedClass &&
          (onSelectClass ? (
            <button
              type="button"
              title={`Class: ${trimmedClass} (click to filter)`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectClass(category, trimmedClass);
              }}
              className="inline-flex min-w-0 max-w-[48%] shrink cursor-pointer items-center gap-1 rounded px-1 py-0.5 font-medium text-slate-600 transition-colors hover:bg-blue-100/70 hover:text-steel dark:text-slate-300 dark:hover:bg-primary/15 dark:hover:text-primary"
            >
              {classParts.code && (
                <span className="shrink-0 font-mono text-[9.5px] font-bold text-steel dark:text-primary">
                  {classParts.code}
                </span>
              )}
              <span className="truncate">{shortClass}</span>
            </button>
          ) : (
            <span
              title={trimmedClass}
              className="inline-flex min-w-0 max-w-[48%] shrink items-center gap-1 font-medium text-slate-600 dark:text-slate-300"
            >
              {classParts.code && (
                <span className="shrink-0 font-mono text-[9.5px] font-bold text-steel dark:text-primary">
                  {classParts.code}
                </span>
              )}
              <span className="truncate">{shortClass}</span>
            </span>
          ))}

        {trimmedClass && trimmedSub && (
          <ChevronRight className="size-3 shrink-0 text-slate-400" />
        )}

        {trimmedSub &&
          (onSelectSubClass ? (
            <button
              type="button"
              title={`Subclass: ${trimmedSub} (click to filter)`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectSubClass(category, trimmedClass, trimmedSub);
              }}
              className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-1 rounded px-1 py-0.5 font-medium text-amber-800 transition-colors hover:bg-amber-100/80 dark:text-amber-300 dark:hover:bg-amber-950/60"
            >
              <Tag className="size-2.5 shrink-0 opacity-80" />
              {subParts.code && (
                <span className="shrink-0 font-mono text-[9.5px] font-bold">
                  {subParts.code}
                </span>
              )}
              <span className="truncate">{shortSub}</span>
            </button>
          ) : (
            <span
              title={trimmedSub}
              className="inline-flex min-w-0 flex-1 items-center gap-1 font-medium text-amber-800 dark:text-amber-300"
            >
              <Tag className="size-2.5 shrink-0 opacity-80" />
              {subParts.code && (
                <span className="shrink-0 font-mono text-[9.5px] font-bold">
                  {subParts.code}
                </span>
              )}
              <span className="truncate">{shortSub}</span>
            </span>
          ))}
      </div>
    );
  }

  // ── 3. Full 3-Step Visual Hierarchy Cards (BookDetailDialog) ──
  if (variant === "hierarchy") {
    return (
      <div
        className={cn(
          "grid grid-cols-1 gap-2 sm:grid-cols-3",
          className,
        )}
      >
        {/* Step 1: Category */}
        <button
          type="button"
          disabled={!onSelectCategory}
          onClick={(e) => {
            if (!onSelectCategory) return;
            e.stopPropagation();
            onSelectCategory(category);
          }}
          className={cn(
            "flex min-w-0 flex-col items-start rounded-xl border p-2.5 text-left transition-all",
            theme.badge,
            onSelectCategory
              ? "cursor-pointer hover:brightness-95 active:scale-[0.99] dark:hover:brightness-110"
              : "cursor-default",
          )}
        >
          <span className="text-[9.5px] font-bold tracking-wider uppercase opacity-70">
            1 · Category
          </span>
          <div className="mt-1 flex w-full min-w-0 items-center gap-1.5">
            {catParts.code && (
              <span
                className={cn(
                  "shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none",
                  theme.codeBadge,
                )}
              >
                {catParts.code}
              </span>
            )}
            <span
              title={category}
              className="line-clamp-2 text-xs font-semibold leading-snug"
            >
              {catParts.title || category}
            </span>
          </div>
        </button>

        {/* Step 2: Class */}
        <button
          type="button"
          disabled={!onSelectClass || !trimmedClass}
          onClick={(e) => {
            if (!onSelectClass || !trimmedClass) return;
            e.stopPropagation();
            onSelectClass(category, trimmedClass);
          }}
          className={cn(
            "flex min-w-0 flex-col items-start rounded-xl border p-2.5 text-left transition-all",
            trimmedClass
              ? "border-slate-200/90 bg-white text-slate-800 dark:border-slate-700/80 dark:bg-card dark:text-slate-100"
              : "border-dashed border-slate-200/80 bg-muted/20 text-slate-400 dark:border-border/60",
            onSelectClass &&
              trimmedClass &&
              "cursor-pointer hover:border-steel/50 hover:bg-blue-50/50 active:scale-[0.99] dark:hover:border-primary/50 dark:hover:bg-primary/10",
          )}
        >
          <span className="text-[9.5px] font-bold tracking-wider uppercase text-slate-400">
            2 · Class
          </span>
          {trimmedClass ? (
            <div className="mt-1 flex w-full min-w-0 items-center gap-1.5">
              {classParts.code ? (
                <span className="shrink-0 rounded bg-slate-200/90 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-slate-700 dark:bg-slate-700 dark:text-slate-100">
                  {classParts.code}
                </span>
              ) : (
                <Layers className="size-3.5 shrink-0 text-slate-400" />
              )}
              <span
                title={trimmedClass}
                className="line-clamp-2 text-xs font-semibold leading-snug"
              >
                {classParts.title || trimmedClass}
              </span>
            </div>
          ) : (
            <span className="mt-1 text-xs italic text-slate-400">General</span>
          )}
        </button>

        {/* Step 3: Subclass */}
        <button
          type="button"
          disabled={!onSelectSubClass || !trimmedSub}
          onClick={(e) => {
            if (!onSelectSubClass || !trimmedSub) return;
            e.stopPropagation();
            onSelectSubClass(category, trimmedClass, trimmedSub);
          }}
          className={cn(
            "flex min-w-0 flex-col items-start rounded-xl border p-2.5 text-left transition-all",
            trimmedSub
              ? "border-amber-200/90 bg-amber-50/80 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200"
              : "border-dashed border-slate-200/80 bg-muted/20 text-slate-400 dark:border-border/60",
            onSelectSubClass &&
              trimmedSub &&
              "cursor-pointer hover:border-amber-400 hover:bg-amber-100/70 active:scale-[0.99] dark:hover:border-amber-600 dark:hover:bg-amber-950/70",
          )}
        >
          <span
            className={cn(
              "text-[9.5px] font-bold tracking-wider uppercase",
              trimmedSub
                ? "text-amber-700/80 dark:text-amber-300/80"
                : "text-slate-400",
            )}
          >
            3 · Subclass
          </span>
          {trimmedSub ? (
            <div className="mt-1 flex w-full min-w-0 items-center gap-1.5">
              <Tag className="size-3 shrink-0 opacity-80" />
              {subParts.code && (
                <span className="shrink-0 rounded bg-amber-200/80 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-amber-950 dark:bg-amber-900/70 dark:text-amber-100">
                  {subParts.code}
                </span>
              )}
              <span
                title={trimmedSub}
                className="line-clamp-2 text-xs font-semibold leading-snug"
              >
                {subParts.title || trimmedSub}
              </span>
            </div>
          ) : (
            <span className="mt-1 text-xs italic text-slate-400">None</span>
          )}
        </button>
      </div>
    );
  }

  // ── 4. Compact & Preview Inline Trail (Manage cards + BookFormDialog preview) ──
  const isCompact = variant === "compact";
  const shortClass = shortenDeweyTitle(classParts.title || trimmedClass || "");
  const shortSub = shortenDeweyTitle(subParts.title || trimmedSub || "");

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-1 text-[10.5px]",
        className,
      )}
    >
      {onSelectCategory ? (
        <button
          type="button"
          title={`Category: ${category}`}
          onClick={(e) => {
            e.stopPropagation();
            onSelectCategory(category);
          }}
          className={cn(
            "inline-flex max-w-full cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 font-semibold transition-all hover:brightness-95 active:scale-[0.98]",
            theme.badge,
          )}
        >
          {catParts.code ? (
            <span
              className={cn(
                "shrink-0 rounded px-1 py-px font-mono text-[9.5px] font-bold leading-none",
                theme.codeBadge,
              )}
            >
              {catParts.code}
            </span>
          ) : (
            <BookOpenText className="size-2.5 shrink-0" />
          )}
          <span className="truncate">
            {isCompact ? shortCatTitle : catParts.title || category}
          </span>
        </button>
      ) : (
        <span
          title={category}
          className={cn(
            "inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 font-semibold",
            theme.badge,
          )}
        >
          {catParts.code ? (
            <span
              className={cn(
                "shrink-0 rounded px-1 py-px font-mono text-[9.5px] font-bold leading-none",
                theme.codeBadge,
              )}
            >
              {catParts.code}
            </span>
          ) : (
            <BookOpenText className="size-2.5 shrink-0" />
          )}
          <span className="truncate">
            {isCompact ? shortCatTitle : catParts.title || category}
          </span>
        </span>
      )}

      {trimmedClass && (
        <>
          <ChevronRight className="size-3 shrink-0 text-slate-400" />
          {onSelectClass ? (
            <button
              type="button"
              title={`Class: ${trimmedClass}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectClass(category, trimmedClass);
              }}
              className="inline-flex max-w-[170px] cursor-pointer items-center gap-1 rounded-full border border-slate-200/90 bg-slate-50 px-2 py-0.5 font-medium text-slate-700 transition-colors hover:border-steel/40 hover:bg-blue-50/70 hover:text-steel dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200"
            >
              {classParts.code && (
                <span className="shrink-0 font-mono text-[9.5px] font-bold text-steel dark:text-primary">
                  {classParts.code}
                </span>
              )}
              <span className="truncate">
                {isCompact ? shortClass : classParts.title || trimmedClass}
              </span>
            </button>
          ) : (
            <span
              title={trimmedClass}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-slate-200/90 bg-slate-50 px-2 py-0.5 font-medium text-slate-700 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200"
            >
              {classParts.code && (
                <span className="shrink-0 font-mono text-[9.5px] font-bold text-steel dark:text-primary">
                  {classParts.code}
                </span>
              )}
              <span className="truncate">
                {isCompact ? shortClass : classParts.title || trimmedClass}
              </span>
            </span>
          )}
        </>
      )}

      {trimmedSub && (
        <>
          <ChevronRight className="size-3 shrink-0 text-slate-400" />
          {onSelectSubClass ? (
            <button
              type="button"
              title={`Subclass: ${trimmedSub}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectSubClass(category, trimmedClass, trimmedSub);
              }}
              className="inline-flex max-w-[180px] cursor-pointer items-center gap-1 rounded-full border border-amber-200/90 bg-amber-50/90 px-2 py-0.5 font-medium text-amber-800 transition-colors hover:border-amber-400 hover:bg-amber-100/80 dark:border-amber-800/70 dark:bg-amber-950/45 dark:text-amber-200"
            >
              <Tag className="size-2.5 shrink-0" />
              {subParts.code && (
                <span className="shrink-0 font-mono text-[9.5px] font-bold">
                  {subParts.code}
                </span>
              )}
              <span className="truncate">
                {isCompact ? shortSub : subParts.title || trimmedSub}
              </span>
            </button>
          ) : (
            <span
              title={trimmedSub}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-amber-200/90 bg-amber-50/90 px-2 py-0.5 font-medium text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/45 dark:text-amber-200"
            >
              <Tag className="size-2.5 shrink-0" />
              {subParts.code && (
                <span className="shrink-0 font-mono text-[9.5px] font-bold">
                  {subParts.code}
                </span>
              )}
              <span className="truncate">
                {isCompact ? shortSub : subParts.title || trimmedSub}
              </span>
            </span>
          )}
        </>
      )}
    </div>
  );
}
