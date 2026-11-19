"use client";

import { Check, ChevronsUpDown } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { UserListItem } from "@/lib/users";
import { cn } from "@/lib/utils";

export type InChargeMode = "staff" | "other";

export function InChargeSelect({
  staff,
  mode,
  userId,
  otherName,
  onModeChange,
  onUserChange,
  onOtherChange,
  loading,
  disabled,
}: {
  staff: UserListItem[];
  mode: InChargeMode;
  userId: string;
  otherName: string;
  onModeChange: (mode: InChargeMode) => void;
  onUserChange: (userId: string) => void;
  onOtherChange: (name: string) => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const activeStaff = useMemo(
    () =>
      staff.filter(
        (user) => user.status !== "RESIGNED" && user.status !== "TERMINATED",
      ),
    [staff],
  );
  const selected = activeStaff.find((user) => user.id === userId) ?? null;

  const triggerLabel =
    mode === "other"
      ? otherName.trim() || "Other (guest / non-staff)"
      : selected
        ? selected.fullName
        : loading
          ? "Loading staff…"
          : "Select staff…";

  return (
    <div className="space-y-2">
      <Popover
        open={disabled ? false : open}
        onOpenChange={(next) => !disabled && setOpen(next)}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            disabled={disabled || loading}
            className="flex h-10 w-full items-center justify-between rounded-lg border border-slate-200/80 bg-white/90 px-3 text-left text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 dark:border-border dark:bg-card/90"
          >
            <span
              className={cn(
                "min-w-0 truncate",
                mode === "staff" && !selected && "text-muted-foreground",
                mode === "other" && !otherName.trim() && "text-muted-foreground",
              )}
            >
              {triggerLabel}
              {mode === "staff" && selected?.department?.name ? (
                <span className="text-muted-foreground">
                  {" "}
                  · {selected.department.name}
                </span>
              ) : null}
            </span>
            <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          className="z-[100] w-[var(--radix-popover-trigger-width)] p-0"
          align="start"
        >
          <Command>
            <CommandInput placeholder="Search name, email, or staff ID…" />
            <CommandList>
              <CommandEmpty>No staff found.</CommandEmpty>
              <CommandGroup>
                <CommandItem
                  value="other guest non-staff lecturer"
                  onSelect={() => {
                    onModeChange("other");
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 size-4 shrink-0",
                      mode === "other" ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="font-medium">Other (guest / non-staff)</span>
                </CommandItem>
                {activeStaff.map((user) => (
                  <CommandItem
                    key={user.id}
                    value={`${user.fullName} ${user.email} ${user.employeeId ?? ""} ${user.department?.name ?? ""}`}
                    onSelect={() => {
                      onModeChange("staff");
                      onUserChange(user.id);
                      setOpen(false);
                    }}
                  >
                    <Check
                      className={cn(
                        "mr-2 size-4 shrink-0",
                        mode === "staff" && userId === user.id
                          ? "opacity-100"
                          : "opacity-0",
                      )}
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {user.fullName}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {user.department?.name ?? "No department"}
                        {user.employeeId ? ` · ID ${user.employeeId}` : ""}
                      </span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {mode === "other" && (
        <input
          type="text"
          required
          minLength={2}
          maxLength={200}
          value={otherName}
          onChange={(e) => onOtherChange(e.target.value)}
          placeholder="Guest lecturer / in-charge name"
          className="h-10 w-full rounded-lg border border-slate-200/80 bg-white/90 px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-ring dark:border-border dark:bg-card/90 dark:text-slate-200"
        />
      )}
    </div>
  );
}
