"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, RotateCcw, Tag, X } from "lucide-react";
import { useMemo } from "react";
import type { LibraryClassificationFacet } from "@/lib/library";
import {
  DEWEY_CATEGORIES,
  FALLBACK_DEWEY_THEME,
  getClassesForCategory,
  getDeweyCategory,
  getDeweyTheme,
  splitDeweyLabel,
} from "@/lib/library-classification";
import { cn } from "@/lib/utils";

type LibraryHierarchyFilterProps = {
  category: string;
  bookClass: string;
  subClass: string;
  facets: LibraryClassificationFacet[];
  fallbackCategories?: string[];
  filteredCount?: number;
  onCategoryChange: (next: string) => void;
  onBookClassChange: (next: string) => void;
  onSubClassChange: (next: string) => void;
  onReset: () => void;
  size?: "sm" | "md";
};

export function LibraryHierarchyFilter({
  category,
  bookClass,
  subClass,
  facets,
  fallbackCategories = [],
  filteredCount,
  onCategoryChange,
  onBookClassChange,
  onSubClassChange,
  onReset,
  size = "md",
}: LibraryHierarchyFilterProps) {
  // Compute counts per category (lowercased key -> total count)
  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of facets) {
      const key = f.category.trim().toLowerCase();
      map.set(key, (map.get(key) ?? 0) + f.count);
    }
    return map;
  }, [facets]);

  // Preserve any legacy/non-Dewey categories that still exist in active books
  const legacyCategories = useMemo(() => {
    const known = new Set(DEWEY_CATEGORIES.map((c) => c.label.toLowerCase()));
    const set = new Map<string, string>();
    for (const f of facets) {
      const key = f.category.trim().toLowerCase();
      if (key && !known.has(key) && !set.has(key)) {
        set.set(key, f.category.trim());
      }
    }
    for (const c of fallbackCategories) {
      const key = c.trim().toLowerCase();
      if (key && !known.has(key) && !set.has(key)) {
        set.set(key, c.trim());
      }
    }
    return Array.from(set.values()).sort((a, b) => a.localeCompare(b));
  }, [facets, fallbackCategories]);

  // Compute class options and counts for the currently selected category
  const { classOptions, classCounts } = useMemo(() => {
    const counts = new Map<string, number>();
    if (category === "ALL") {
      return {
        classOptions: [] as string[],
        classCounts: counts,
      };
    }

    const catLower = category.trim().toLowerCase();
    const standard = getClassesForCategory(category);
    const seen = new Map<string, string>();
    for (const cls of standard) {
      seen.set(cls.toLowerCase(), cls);
    }
    for (const f of facets) {
      if (f.category.trim().toLowerCase() !== catLower) continue;
      const cls = f.bookClass?.trim();
      if (!cls) continue;
      const clsLower = cls.toLowerCase();
      if (!seen.has(clsLower)) seen.set(clsLower, cls);
      counts.set(clsLower, (counts.get(clsLower) ?? 0) + f.count);
    }

    return {
      classOptions: Array.from(seen.values()),
      classCounts: counts,
    };
  }, [category, facets]);

  // Compute subclass options and counts for the selected category (and class if chosen)
  const subClassItems = useMemo(() => {
    if (category === "ALL") return [] as Array<{ label: string; count: number }>;
    const catLower = category.trim().toLowerCase();
    const clsLower = bookClass !== "ALL" ? bookClass.trim().toLowerCase() : null;
    const labels = new Map<string, string>();
    const counts = new Map<string, number>();

    for (const f of facets) {
      if (f.category.trim().toLowerCase() !== catLower) continue;
      if (clsLower && (f.bookClass?.trim().toLowerCase() ?? "") !== clsLower) {
        continue;
      }
      const sub = f.subClass?.trim();
      if (!sub) continue;
      const subKey = sub.toLowerCase();
      if (!labels.has(subKey)) labels.set(subKey, sub);
      counts.set(subKey, (counts.get(subKey) ?? 0) + f.count);
    }

    return Array.from(labels.entries())
      .map(([key, label]) => ({ label, count: counts.get(key) ?? 0 }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [category, bookClass, facets]);

  const hasHierarchyFilter =
    category !== "ALL" || bookClass !== "ALL" || subClass !== "ALL";

  const selectedCatDef = category !== "ALL" ? getDeweyCategory(category) : null;
  const selectedCatTheme =
    category !== "ALL" ? getDeweyTheme(category) : FALLBACK_DEWEY_THEME;
  const selectedCatParts =
    category !== "ALL" ? splitDeweyLabel(category) : null;
  const selectedClassParts =
    bookClass !== "ALL" ? splitDeweyLabel(bookClass) : null;

  const selectClass = cn(
    "w-full border border-input bg-card font-medium text-foreground outline-none transition-colors focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-55",
    size === "sm"
      ? "h-9 rounded-lg px-2.5 text-base sm:text-xs"
      : "h-10 rounded-xl px-3 text-base sm:text-xs",
  );

  return (
    <div className="space-y-2.5">
      {/* Compact Cascading Dropdowns: Category -> Class -> Subclass */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <select
          value={category}
          onChange={(e) => onCategoryChange(e.target.value)}
          aria-label="Filter by category"
          className={selectClass}
        >
          <option value="ALL">All Categories (000–900)</option>
          {DEWEY_CATEGORIES.map((def) => {
            const count = categoryCounts.get(def.label.toLowerCase()) ?? 0;
            return (
              <option key={def.code} value={def.label}>
                {def.label}
                {count > 0 ? ` (${count})` : ""}
              </option>
            );
          })}
          {legacyCategories.map((legacy) => {
            const count = categoryCounts.get(legacy.toLowerCase()) ?? 0;
            return (
              <option key={legacy} value={legacy}>
                {legacy}
                {count > 0 ? ` (${count})` : ""}
              </option>
            );
          })}
        </select>

        <select
          value={bookClass}
          onChange={(e) => onBookClassChange(e.target.value)}
          disabled={category === "ALL" || classOptions.length === 0}
          aria-label="Filter by class"
          className={selectClass}
        >
          <option value="ALL">
            {category === "ALL"
              ? "All Classes (select category)"
              : classOptions.length === 0
                ? "No classes available"
                : "All Classes"}
          </option>
          {classOptions.map((cls) => {
            const count = classCounts.get(cls.toLowerCase()) ?? 0;
            return (
              <option key={cls} value={cls}>
                {cls}
                {count > 0 ? ` (${count})` : ""}
              </option>
            );
          })}
        </select>

        <select
          value={subClass}
          onChange={(e) => onSubClassChange(e.target.value)}
          disabled={category === "ALL" || subClassItems.length === 0}
          aria-label="Filter by subclass"
          className={selectClass}
        >
          <option value="ALL">
            {category === "ALL"
              ? "All Subclasses (select category)"
              : subClassItems.length === 0
                ? "No subclasses yet"
                : "All Subclasses"}
          </option>
          {subClassItems.map((item) => (
            <option key={item.label} value={item.label}>
              {item.label} ({item.count})
            </option>
          ))}
        </select>
      </div>

      {/* Active Hierarchy Path Breadcrumb (shown only when a filter is active) */}
      <AnimatePresence initial={false}>
        {hasHierarchyFilter && (
          <motion.div
            key="breadcrumb"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-1.5 shadow-xs dark:border-border dark:bg-card/80"
          >
            <div className="flex flex-wrap items-center gap-1 text-[11px]">
              <span className="mr-1 font-semibold text-slate-400">Filter:</span>
              {category !== "ALL" && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold",
                    selectedCatTheme.badge,
                  )}
                >
                  {selectedCatParts?.code && (
                    <span
                      className={cn(
                        "rounded px-1 font-mono text-[10px] font-bold",
                        selectedCatTheme.codeBadge,
                      )}
                    >
                      {selectedCatParts.code}
                    </span>
                  )}
                  <span>
                    {selectedCatDef?.shortLabel ??
                      selectedCatParts?.title ??
                      category}
                  </span>
                  <button
                    type="button"
                    onClick={() => onCategoryChange("ALL")}
                    aria-label="Clear category filter"
                    className="ml-0.5 cursor-pointer rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/15"
                  >
                    <X className="size-2.5" />
                  </button>
                </span>
              )}

              {bookClass !== "ALL" && (
                <>
                  <ChevronRight className="size-3.5 text-slate-400" />
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700 dark:border-slate-700 dark:bg-muted dark:text-slate-200">
                    {selectedClassParts?.code && (
                      <span className="font-mono text-[10px] font-bold text-steel dark:text-primary">
                        {selectedClassParts.code}
                      </span>
                    )}
                    <span>{selectedClassParts?.title ?? bookClass}</span>
                    <button
                      type="button"
                      onClick={() => onBookClassChange("ALL")}
                      aria-label="Clear class filter"
                      className="ml-0.5 cursor-pointer rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/15"
                    >
                      <X className="size-2.5" />
                    </button>
                  </span>
                </>
              )}

              {subClass !== "ALL" && (
                <>
                  <ChevronRight className="size-3.5 text-slate-400" />
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                    <Tag className="size-2.5" />
                    <span>{subClass}</span>
                    <button
                      type="button"
                      onClick={() => onSubClassChange("ALL")}
                      aria-label="Clear subclass filter"
                      className="ml-0.5 cursor-pointer rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/15"
                    >
                      <X className="size-2.5" />
                    </button>
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {filteredCount !== undefined && (
                <span className="text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  {filteredCount} book{filteredCount === 1 ? "" : "s"}
                </span>
              )}
              <button
                type="button"
                onClick={onReset}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-steel transition-colors hover:bg-blue-50 dark:text-primary dark:hover:bg-primary/10"
              >
                <RotateCcw className="size-3" />
                Reset
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
