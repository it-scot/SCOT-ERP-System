"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronRight,
  FolderTree,
  Layers,
  RotateCcw,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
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
  totalCatalogCount?: number;
  filteredCount?: number;
  onCategoryChange: (next: string) => void;
  onBookClassChange: (next: string) => void;
  onSubClassChange: (next: string) => void;
  onReset: () => void;
};

export function LibraryHierarchyFilter({
  category,
  bookClass,
  subClass,
  facets,
  fallbackCategories = [],
  totalCatalogCount,
  filteredCount,
  onCategoryChange,
  onBookClassChange,
  onSubClassChange,
  onReset,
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
  const { classOptions, classCounts, activeClassesWithBooks } = useMemo(() => {
    const counts = new Map<string, number>();
    if (category === "ALL") {
      return {
        classOptions: [] as string[],
        classCounts: counts,
        activeClassesWithBooks: [] as Array<{ label: string; count: number }>,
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

    const options = Array.from(seen.values());
    const withBooks = options
      .map((label) => ({
        label,
        count: counts.get(label.toLowerCase()) ?? 0,
      }))
      .filter((item) => item.count > 0);

    return {
      classOptions: options,
      classCounts: counts,
      activeClassesWithBooks: withBooks,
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

  return (
    <div className="space-y-3">
      {/* Quick Category Pill Strip (Dewey 000 - 900) */}
      <div className="custom-scrollbar -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1.5">
        <button
          type="button"
          onClick={() => onCategoryChange("ALL")}
          className={cn(
            "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-all active:scale-[0.98]",
            category === "ALL"
              ? "border-navy bg-navy text-white shadow-sm dark:border-gold dark:bg-gold dark:text-navy"
              : "border-slate-200/90 bg-card text-slate-700 hover:bg-muted dark:border-border dark:text-slate-200",
          )}
        >
          <Sparkles className="size-3" />
          All
          {totalCatalogCount !== undefined && (
            <span
              className={cn(
                "rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums",
                category === "ALL"
                  ? "bg-white/20 text-white dark:bg-navy/20 dark:text-navy"
                  : "bg-muted text-slate-600 dark:text-slate-300",
              )}
            >
              {totalCatalogCount}
            </span>
          )}
        </button>

        {DEWEY_CATEGORIES.map((def) => {
          const Icon = def.icon;
          const active = category.toLowerCase() === def.label.toLowerCase();
          const count = categoryCounts.get(def.label.toLowerCase()) ?? 0;

          return (
            <button
              key={def.code}
              type="button"
              title={def.label}
              onClick={() => onCategoryChange(active ? "ALL" : def.label)}
              className={cn(
                "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-all active:scale-[0.98]",
                active ? def.theme.pillActive : def.theme.pillIdle,
              )}
            >
              <span
                className={cn(
                  "rounded px-1 py-0.2 font-mono text-[10px] font-bold leading-tight",
                  active
                    ? "bg-white/20 text-current"
                    : def.theme.codeBadge,
                )}
              >
                {def.code}
              </span>
              <Icon className="size-3 shrink-0 opacity-85" />
              <span className="whitespace-nowrap">{def.shortLabel}</span>
              {count > 0 && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold tabular-nums",
                    active
                      ? "bg-white/20 text-current"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}

        {legacyCategories.map((legacy) => {
          const active = category.toLowerCase() === legacy.toLowerCase();
          const count = categoryCounts.get(legacy.toLowerCase()) ?? 0;
          return (
            <button
              key={legacy}
              type="button"
              onClick={() => onCategoryChange(active ? "ALL" : legacy)}
              className={cn(
                "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-all active:scale-[0.98]",
                active
                  ? FALLBACK_DEWEY_THEME.pillActive
                  : FALLBACK_DEWEY_THEME.pillIdle,
              )}
            >
              <span className="whitespace-nowrap">{legacy}</span>
              {count > 0 && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold tabular-nums",
                    active
                      ? "bg-white/20 text-current"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Cascading Hierarchy Filter Card: Category -> Class -> Subclass */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-3 shadow-sm backdrop-blur-md sm:p-3.5 dark:border-border dark:bg-card/90">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-600 uppercase dark:text-slate-300">
            <FolderTree className="size-3.5 text-steel dark:text-primary" />
            Browse by Hierarchy
            <span className="hidden font-normal tracking-normal text-slate-400 normal-case sm:inline">
              (Category → Class → Subclass)
            </span>
          </div>
          {hasHierarchyFilter && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-steel transition-colors hover:bg-blue-50 dark:text-primary dark:hover:bg-primary/10"
            >
              <RotateCcw className="size-3" />
              Reset hierarchy
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {/* Level 1: Category */}
          <label className="block space-y-1">
            <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span className="grid size-4 place-items-center rounded-full bg-navy/10 font-mono text-[9px] font-bold text-navy dark:bg-gold/20 dark:text-gold">
                1
              </span>
              Category
            </span>
            <select
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
              aria-label="Filter by Dewey category"
              className="h-9 w-full rounded-xl border border-input bg-card px-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-ring sm:text-xs"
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
          </label>

          {/* Level 2: Class */}
          <label className="block space-y-1">
            <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span className="grid size-4 place-items-center rounded-full bg-navy/10 font-mono text-[9px] font-bold text-navy dark:bg-gold/20 dark:text-gold">
                2
              </span>
              Class
            </span>
            <select
              value={bookClass}
              onChange={(e) => onBookClassChange(e.target.value)}
              disabled={category === "ALL" || classOptions.length === 0}
              aria-label="Filter by book class"
              className="h-9 w-full rounded-xl border border-input bg-card px-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-55 sm:text-xs"
            >
              <option value="ALL">
                {category === "ALL"
                  ? "Select a category first…"
                  : classOptions.length === 0
                    ? "No classes for this category"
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
          </label>

          {/* Level 3: Subclass */}
          <label className="block space-y-1">
            <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span className="grid size-4 place-items-center rounded-full bg-navy/10 font-mono text-[9px] font-bold text-navy dark:bg-gold/20 dark:text-gold">
                3
              </span>
              Subclass
            </span>
            <select
              value={subClass}
              onChange={(e) => onSubClassChange(e.target.value)}
              disabled={category === "ALL" || subClassItems.length === 0}
              aria-label="Filter by book subclass"
              className="h-9 w-full rounded-xl border border-input bg-card px-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-55 sm:text-xs"
            >
              <option value="ALL">
                {category === "ALL"
                  ? "Select a category / class first…"
                  : subClassItems.length === 0
                    ? "No subclasses added yet"
                    : "All Subclasses"}
              </option>
              {subClassItems.map((item) => (
                <option key={item.label} value={item.label}>
                  {item.label} ({item.count})
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Quick Class Chips when a Category is selected & has books in classes */}
        <AnimatePresence initial={false}>
          {category !== "ALL" && activeClassesWithBooks.length > 0 && (
            <motion.div
              key="class-chips"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden"
            >
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 dark:border-border/60">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  <Layers className="size-3" />
                  Classes:
                </span>
                {activeClassesWithBooks.map((item) => {
                  const active =
                    bookClass.toLowerCase() === item.label.toLowerCase();
                  const parts = splitDeweyLabel(item.label);
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() =>
                        onBookClassChange(active ? "ALL" : item.label)
                      }
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-all active:scale-[0.98]",
                        active
                          ? "border-steel bg-steel text-white shadow-xs dark:border-primary dark:bg-primary dark:text-primary-foreground"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-steel/40 hover:bg-blue-50/70 dark:border-border dark:bg-muted/50 dark:text-slate-200",
                      )}
                    >
                      {parts.code && (
                        <span
                          className={cn(
                            "font-mono text-[10px] font-bold",
                            active
                              ? "text-white/90 dark:text-current"
                              : "text-steel dark:text-primary",
                          )}
                        >
                          {parts.code}
                        </span>
                      )}
                      <span>{parts.title}</span>
                      <span
                        className={cn(
                          "rounded-full px-1 font-mono text-[10px] tabular-nums",
                          active
                            ? "bg-white/20"
                            : "bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
                        )}
                      >
                        {item.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Quick Subclass Chips when Subclasses exist under the chosen Category/Class */}
        <AnimatePresence initial={false}>
          {category !== "ALL" && subClassItems.length > 0 && (
            <motion.div
              key="subclass-chips"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden"
            >
              <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2 dark:border-border/60">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  <Tag className="size-3" />
                  Subclasses:
                </span>
                {subClassItems.map((item) => {
                  const active =
                    subClass.toLowerCase() === item.label.toLowerCase();
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() =>
                        onSubClassChange(active ? "ALL" : item.label)
                      }
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-all active:scale-[0.98]",
                        active
                          ? "border-amber-500 bg-amber-500 text-white shadow-xs dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950"
                          : "border-amber-200/90 bg-amber-50/80 text-amber-800 hover:border-amber-400 hover:bg-amber-100/80 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200",
                      )}
                    >
                      <Tag className="size-2.5 shrink-0" />
                      <span>{item.label}</span>
                      <span
                        className={cn(
                          "rounded-full px-1 font-mono text-[10px] tabular-nums",
                          active
                            ? "bg-black/15"
                            : "bg-amber-200/70 text-amber-900 dark:bg-amber-900/60 dark:text-amber-100",
                        )}
                      >
                        {item.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Active Breadcrumb Trail */}
        <AnimatePresence initial={false}>
          {hasHierarchyFilter && (
            <motion.div
              key="breadcrumb"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-slate-50/80 px-2.5 py-1.5 dark:border-border/80 dark:bg-muted/40"
            >
              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                <span className="mr-1 font-semibold text-slate-400">Path:</span>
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
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700 dark:border-slate-700 dark:bg-card dark:text-slate-200">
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

              {filteredCount !== undefined && (
                <span className="text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  {filteredCount} book{filteredCount === 1 ? "" : "s"} found
                </span>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
