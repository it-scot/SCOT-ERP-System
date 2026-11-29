"use client";

import { useEffect, useState } from "react";
import { WriteButton } from "@/components/erp/WriteButton";
import { useRoleLimits, useUpdateRoleLimits } from "@/hooks/use-role-limits";
import { ROLE_LABELS, type Role } from "@/lib/users";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type DraftRow = {
  role: Role;
  mode: "unlimited" | "limited";
  maxCount: string;
};

type RoleLimitsSettingsProps = {
  actorView: "HR" | "DI";
};

export function RoleLimitsSettings({ actorView }: RoleLimitsSettingsProps) {
  const limitsQuery = useRoleLimits();
  const updateLimits = useUpdateRoleLimits();
  const [drafts, setDrafts] = useState<DraftRow[]>([]);

  useEffect(() => {
    if (!limitsQuery.data) return;
    setDrafts(
      limitsQuery.data.map((row) => ({
        role: row.role,
        mode: row.unlimited || row.maxCount === null ? "unlimited" : "limited",
        maxCount: row.maxCount === null ? "1" : String(row.maxCount),
      })),
    );
  }, [limitsQuery.data]);

  const setRow = (role: Role, patch: Partial<DraftRow>) => {
    setDrafts((prev) =>
      prev.map((row) => (row.role === role ? { ...row, ...patch } : row)),
    );
  };

  const save = () => {
    const limits = drafts.map((row) => {
      if (row.mode === "unlimited") {
        return { role: row.role, maxCount: null };
      }
      const parsed = Number.parseInt(row.maxCount, 10);
      return {
        role: row.role,
        maxCount: Number.isFinite(parsed) && parsed >= 1 ? parsed : 1,
      };
    });
    return updateLimits.mutateAsync({
      limits,
      actorRole: actorView,
    });
  };

  const countByRole = new Map(
    (limitsQuery.data ?? []).map((row) => [row.role, row.activeCount] as const),
  );

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Role Limits
          </h2>
          <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
            Maximum active staff per employee role. Soft-deleted staff do not count. HR, DI, and
            Admin & Logistics are system admins and are not listed here.
          </p>
        </div>
        <WriteButton
          type="button"
          pending={updateLimits.isPending}
          disabled={limitsQuery.isLoading || drafts.length === 0}
          onClick={() => save()}
          className="btn-primary h-9 rounded-lg px-4 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
        >
          {updateLimits.isPending ? "Saving…" : "Save role limits"}
        </WriteButton>
      </div>

      {limitsQuery.isLoading && (
        <p className="font-sans text-sm text-slate-500 dark:text-slate-400">Loading…</p>
      )}

      {limitsQuery.isError && (
        <p className="font-sans text-sm text-rose-600 dark:text-rose-400">
          Could not load role limits.
        </p>
      )}

      {drafts.length > 0 && (
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full min-w-[520px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-border">
                <th className="pb-2 font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                  Role
                </th>
                <th className="pb-2 font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                  Active now
                </th>
                <th className="pb-2 font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                  Limit
                </th>
                <th className="pb-2 font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                  Max users
                </th>
              </tr>
            </thead>
            <tbody>
              {drafts.map((row) => {
                const active = countByRole.get(row.role) ?? 0;
                return (
                  <tr
                    key={row.role}
                    className="border-b border-slate-100 last:border-0 dark:border-border/60"
                  >
                    <td className="py-3 pr-3 font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                      {ROLE_LABELS[row.role]}
                    </td>
                    <td className="py-3 pr-3 font-sans text-sm text-slate-600 dark:text-slate-300">
                      {active}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="inline-flex rounded-lg border border-slate-200/80 bg-muted/40 p-0.5 dark:border-border dark:bg-muted/30">
                        <button
                          type="button"
                          onClick={() => setRow(row.role, { mode: "limited" })}
                          className={cn(
                            "h-8 rounded-md px-2.5 font-sans text-xs font-medium transition-colors cursor-pointer",
                            row.mode === "limited"
                              ? "bg-white text-slate-900 shadow-sm dark:bg-card dark:text-slate-100"
                              : "text-slate-500 dark:text-slate-400",
                          )}
                        >
                          Limited
                        </button>
                        <button
                          type="button"
                          onClick={() => setRow(row.role, { mode: "unlimited" })}
                          className={cn(
                            "h-8 rounded-md px-2.5 font-sans text-xs font-medium transition-colors cursor-pointer",
                            row.mode === "unlimited"
                              ? "bg-white text-slate-900 shadow-sm dark:bg-card dark:text-slate-100"
                              : "text-slate-500 dark:text-slate-400",
                          )}
                        >
                          Unlimited
                        </button>
                      </div>
                    </td>
                    <td className="py-3">
                      {row.mode === "unlimited" ? (
                        <span className="font-sans text-xs text-slate-500 dark:text-slate-400">
                          No maximum
                        </span>
                      ) : (
                        <div className="max-w-[7rem]">
                          <Label htmlFor={`role-limit-${row.role}`} className="sr-only">
                            Max {ROLE_LABELS[row.role]}
                          </Label>
                          <Input
                            id={`role-limit-${row.role}`}
                            type="number"
                            min={1}
                            step={1}
                            value={row.maxCount}
                            onChange={(event) =>
                              setRow(row.role, { maxCount: event.target.value })
                            }
                            className="h-9"
                          />
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
