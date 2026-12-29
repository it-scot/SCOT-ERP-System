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
  variant?: "compact" | "hierarchy" | "preview";
  onSelectCategory?: (category: string) => void;
  onSelectClass?: (category: string, bookClass: string) => void;
  onSelectSubClass?: (
    category: string,
    bookClass: string | null,
    subClass: string,
  ) => void;
  className?: string;
};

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

  const catDisplayTitle =
    variant === "compact" && def
      ? def.shortLabel
      : catParts.title || category;

  const trimmedClass = bookClass?.trim() || null;
  const trimmedSub = subClass?.trim() || null;
  const showChevrons = variant === "hierarchy" || variant === "preview";

  const catTagContent = (
    <>
      {catParts.code ? (
        <span
          className={cn(
            "shrink-0 rounded px-1 py-0.2 font-mono text-[10px] font-bold leading-tight",
            theme.codeBadge,
          )}
        >
          {catParts.code}
        </span>
      ) : (
        <BookOpenText className="size-3 shrink-0" />
      )}
      <span className="truncate">{catDisplayTitle}</span>
    </>
  );

  const classTagContent = trimmedClass ? (
    <>
      {classParts.code ? (
        <span className="shrink-0 rounded bg-slate-200/90 px-1 py-0.2 font-mono text-[10px] font-bold leading-tight text-slate-700 dark:bg-slate-700 dark:text-slate-100">
          {classParts.code}
        </span>
      ) : (
        <Layers className="size-3 shrink-0 text-slate-500 dark:text-slate-400" />
      )}
      <span className="truncate">{classParts.title || trimmedClass}</span>
    </>
  ) : null;

  const subTagContent = trimmedSub ? (
    <>
      <Tag className="size-2.5 shrink-0" />
      {subParts.code && (
        <span className="shrink-0 font-mono text-[10px] font-bold">
          {subParts.code}
        </span>
      )}
      <span className="truncate">{subParts.title || trimmedSub}</span>
    </>
  ) : null;

  const baseCatPill = cn(
    "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-all",
    theme.badge,
    onSelectCategory &&
      "cursor-pointer hover:brightness-95 active:scale-[0.98] dark:hover:brightness-110",
  );

  const baseClassPill = cn(
    "inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 transition-all dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200",
    onSelectClass &&
      "cursor-pointer hover:border-steel/50 hover:bg-blue-50/70 hover:text-steel active:scale-[0.98] dark:hover:border-primary/50 dark:hover:bg-primary/10 dark:hover:text-primary",
  );

  const baseSubPill = cn(
    "inline-flex max-w-full items-center gap-1 rounded-full border border-amber-200/90 bg-amber-50/90 px-2 py-0.5 text-[11px] font-medium text-amber-800 transition-all dark:border-amber-800/70 dark:bg-amber-950/45 dark:text-amber-200",
    onSelectSubClass &&
      "cursor-pointer hover:border-amber-400 hover:bg-amber-100/80 active:scale-[0.98] dark:hover:border-amber-600 dark:hover:bg-amber-950/75",
  );

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-1.5",
        showChevrons && "gap-1",
        className,
      )}
    >
      {onSelectCategory ? (
        <button
          type="button"
          title={`Filter by category: ${category}`}
          onClick={(e) => {
            e.stopPropagation();
            onSelectCategory(category);
          }}
          className={baseCatPill}
        >
          {catTagContent}
        </button>
      ) : (
        <span title={category} className={baseCatPill}>
          {catTagContent}
        </span>
      )}

      {trimmedClass && (
        <>
          {showChevrons && (
            <ChevronRight className="size-3.5 shrink-0 text-slate-400" />
          )}
          {onSelectClass ? (
            <button
              type="button"
              title={`Filter by class: ${trimmedClass}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectClass(category, trimmedClass);
              }}
              className={baseClassPill}
            >
              {classTagContent}
            </button>
          ) : (
            <span title={trimmedClass} className={baseClassPill}>
              {classTagContent}
            </span>
          )}
        </>
      )}

      {trimmedSub && (
        <>
          {showChevrons && (
            <ChevronRight className="size-3.5 shrink-0 text-slate-400" />
          )}
          {onSelectSubClass ? (
            <button
              type="button"
              title={`Filter by subclass: ${trimmedSub}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectSubClass(category, trimmedClass, trimmedSub);
              }}
              className={baseSubPill}
            >
              {subTagContent}
            </button>
          ) : (
            <span title={trimmedSub} className={baseSubPill}>
              {subTagContent}
            </span>
          )}
        </>
      )}
    </div>
  );
}
