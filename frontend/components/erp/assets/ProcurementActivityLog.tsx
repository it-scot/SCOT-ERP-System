"use client";

import { useState } from "react";
import { formatAssetDateTime, type ProcurementActivity } from "@/lib/assets";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

export function ProcurementActivityLog({
  activities,
  defaultOpen,
}: {
  activities: ProcurementActivity[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  const rows = [...(activities ?? [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return (
    <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/80 dark:border-border dark:bg-muted/20">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left cursor-pointer"
      >
        <span className="font-sans text-xs font-medium text-slate-700 dark:text-slate-200">
          Activity log
          {rows.length > 0 ? (
            <span className="ml-1.5 text-slate-400">({rows.length})</span>
          ) : null}
        </span>
        <span className="font-sans text-[11px] text-slate-400">{open ? "Hide" : "Show"}</span>
      </button>
      {open && (
        <div className="custom-scrollbar max-h-48 overflow-y-auto border-t border-slate-200/70 px-3 py-2 dark:border-border">
          {rows.length === 0 ? (
            <p className="py-2 font-sans text-xs text-slate-500">No activity yet.</p>
          ) : (
            <ul className="space-y-2">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className={cn(
                    "rounded-lg border border-slate-200/70 bg-white/80 px-2.5 py-2 dark:border-border dark:bg-card/70",
                  )}
                >
                  <p className="font-sans text-xs text-slate-700 dark:text-slate-200">
                    {row.message}
                  </p>
                  <p className="mt-0.5 font-sans text-[11px] text-slate-400">
                    {formatAssetDateTime(row.createdAt)}
                    {row.actor ? ` · ${formatStaffCardName(row.actor)}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
