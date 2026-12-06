"use client";

import { cn } from "@/lib/utils";

/** Same pastel pills used on the Classrooms list and classroom booking form. */
export function ClassroomFacilityBadges({
  facilities,
  emptyLabel,
  className,
}: {
  facilities: Array<{ id: string; name: string }>;
  /** When set, shown if the classroom has no built-in facilities. */
  emptyLabel?: string;
  className?: string;
}) {
  if (facilities.length === 0) {
    if (!emptyLabel) return null;
    return (
      <p className={cn("font-sans text-[11px] text-slate-400 dark:text-slate-500", className)}>
        {emptyLabel}
      </p>
    );
  }

  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {facilities.map((facility) => (
        <span
          key={facility.id}
          className={cn(
            "rounded-full border px-2 py-0.5 text-[10px] font-medium",
            facility.name === "Projector"
              ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
              : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
          )}
        >
          {facility.name === "Projector" ? "🖥️ " : ""}
          {facility.name}
        </span>
      ))}
    </div>
  );
}
