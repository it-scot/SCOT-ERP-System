"use client";

import { CalendarClock, Check, ChevronsUpDown } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatStaffCardName, isInactiveStaff, type UserListItem } from "@/lib/users";
import { cn } from "@/lib/utils";

export type OnboardingPickerOption = {
  id: string;
  displayName: string;
  joiningDate: string;
  departmentName?: string | null;
  designation?: string | null;
  employeeId?: string | null;
  scotEmail?: string | null;
  requestedCount?: number;
};

/** Prefix used to distinguish onboarding candidate IDs inside unified staff pickers. */
export const ONBOARDING_VALUE_PREFIX = "onboarding:";

export function SearchableStaffSelect({
  staff,
  onboardingCandidates,
  value,
  onChange,
  loading,
  disabled,
  placeholder = "Search staff…",
  emptyText = "No staff found.",
  allowClear = false,
  clearLabel = "No supervisor (auto-link)",
  excludeUserIds,
  includeInactive = false,
}: {
  staff: UserListItem[];
  /** Optional active onboarding candidates displayed in a highlighted section with joining date. */
  onboardingCandidates?: OnboardingPickerOption[];
  value: string;
  onChange: (userId: string) => void;
  loading?: boolean;
  disabled?: boolean;
  placeholder?: string;
  emptyText?: string;
  /** Show a clear row that calls onChange(""). */
  allowClear?: boolean;
  clearLabel?: string;
  excludeUserIds?: string[];
  includeInactive?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const excluded = useMemo(() => new Set(excludeUserIds ?? []), [excludeUserIds]);
  const activeStaff = useMemo(
    () =>
      staff.filter(
        (user) =>
          (includeInactive || !isInactiveStaff(user)) && !excluded.has(user.id),
      ),
    [staff, excluded, includeInactive],
  );
  const candidates = onboardingCandidates ?? [];
  const selectedCandidate = value.startsWith(ONBOARDING_VALUE_PREFIX)
    ? candidates.find(
        (c) => c.id === value.slice(ONBOARDING_VALUE_PREFIX.length),
      ) ?? null
    : null;
  const selected = !selectedCandidate
    ? activeStaff.find((user) => user.id === value) ?? null
    : null;

  return (
    <Popover open={disabled ? false : open} onOpenChange={(next) => !disabled && setOpen(next)}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          disabled={disabled || loading}
          className={cn(
            "flex h-10 w-full items-center justify-between rounded-lg border border-input bg-card px-3 text-left text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-60",
            selectedCandidate &&
              "border-amber-300 bg-amber-50/70 dark:border-amber-700 dark:bg-amber-950/30",
          )}
        >
          <span
            className={cn(
              "flex min-w-0 items-center gap-2 truncate",
              !selected && !selectedCandidate && "text-muted-foreground",
            )}
          >
            {selectedCandidate ? (
              <>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                  <CalendarClock className="size-3" />
                  Onboarding · {selectedCandidate.joiningDate.slice(0, 10)}
                </span>
                <span className="truncate font-medium text-amber-950 dark:text-amber-100">
                  {selectedCandidate.displayName}
                </span>
                {selectedCandidate.departmentName ? (
                  <span className="truncate text-amber-800/80 dark:text-amber-200/80">
                    · {selectedCandidate.departmentName}
                  </span>
                ) : null}
              </>
            ) : selected ? (
              <span className="truncate">
                {formatStaffCardName(selected)}
                {selected.department?.name ? (
                  <span className="text-muted-foreground"> · {selected.department.name}</span>
                ) : null}
                {selected.employeeId ? (
                  <span className="text-muted-foreground"> · {selected.employeeId}</span>
                ) : null}
              </span>
            ) : loading ? (
              "Loading staff…"
            ) : (
              placeholder
            )}
          </span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search name, email, staff ID, or onboarding joiner…" />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            {candidates.length > 0 && (
              <>
                <CommandGroup heading="Onboarding joiners (upcoming)">
                  {candidates.map((cand) => {
                    const itemVal = `${ONBOARDING_VALUE_PREFIX}${cand.id}`;
                    const joinDate = cand.joiningDate.slice(0, 10);
                    return (
                      <CommandItem
                        key={itemVal}
                        value={`onboarding ${cand.displayName} ${cand.departmentName ?? ""} ${cand.employeeId ?? ""} ${joinDate}`}
                        onSelect={() => {
                          onChange(itemVal);
                          setOpen(false);
                        }}
                        className="bg-amber-50/70 data-[selected=true]:bg-amber-100/90 dark:bg-amber-950/25 dark:data-[selected=true]:bg-amber-900/40"
                      >
                        <Check
                          className={cn(
                            "mr-2 size-4 shrink-0 text-amber-700 dark:text-amber-300",
                            value === itemVal ? "opacity-100" : "opacity-0",
                          )}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-semibold text-amber-950 dark:text-amber-100">
                              {cand.displayName}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:bg-amber-800/70 dark:text-amber-100">
                              <CalendarClock className="size-2.5" />
                              Onboarding · Joins {joinDate}
                            </span>
                          </span>
                          <span className="block truncate text-[11px] text-amber-900/75 dark:text-amber-200/75">
                            {cand.departmentName ?? "No department"}
                            {cand.employeeId ? ` · ID ${cand.employeeId}` : ""}
                            {cand.requestedCount
                              ? ` · ${cand.requestedCount} HOD requested`
                              : ""}
                          </span>
                        </span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
                <CommandSeparator />
              </>
            )}
            <CommandGroup heading={candidates.length > 0 ? "Active staff" : undefined}>
              {allowClear ? (
                <CommandItem
                  value="__clear__ none auto-link"
                  onSelect={() => {
                    onChange("");
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 size-4 shrink-0",
                      !value ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="text-muted-foreground">{clearLabel}</span>
                </CommandItem>
              ) : null}
              {activeStaff.map((user) => (
                <CommandItem
                  key={user.id}
                  value={`${formatStaffCardName(user)} ${user.fullName} ${user.email} ${user.employeeId ?? ""} ${user.department?.name ?? ""}`}
                  onSelect={() => {
                    onChange(user.id);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 size-4 shrink-0",
                      value === user.id ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{formatStaffCardName(user)}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {user.department?.name ?? "No department"}
                      {user.employeeId ? ` · ID ${user.employeeId}` : ""}
                      {user.email ? ` · ${user.email}` : ""}
                    </span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
