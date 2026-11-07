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

export function SearchableStaffSelect({
  staff,
  value,
  onChange,
  loading,
  disabled,
  placeholder = "Search staff…",
  emptyText = "No staff found.",
}: {
  staff: UserListItem[];
  value: string;
  onChange: (userId: string) => void;
  loading?: boolean;
  disabled?: boolean;
  placeholder?: string;
  emptyText?: string;
}) {
  const [open, setOpen] = useState(false);
  const activeStaff = useMemo(
    () =>
      staff.filter(
        (user) => user.status !== "RESIGNED" && user.status !== "TERMINATED",
      ),
    [staff],
  );
  const selected = activeStaff.find((user) => user.id === value) ?? null;

  return (
    <Popover open={disabled ? false : open} onOpenChange={(next) => !disabled && setOpen(next)}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          disabled={disabled || loading}
          className="flex h-10 w-full items-center justify-between rounded-lg border border-input bg-card px-3 text-left text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
        >
          <span className={cn("min-w-0 truncate", !selected && "text-muted-foreground")}>
            {selected ? (
              <>
                {selected.fullName}
                {selected.department?.name ? (
                  <span className="text-muted-foreground"> · {selected.department.name}</span>
                ) : null}
              </>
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
          <CommandInput placeholder="Search name, email, or staff ID…" />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              {activeStaff.map((user) => (
                <CommandItem
                  key={user.id}
                  value={`${user.fullName} ${user.email} ${user.employeeId ?? ""} ${user.department?.name ?? ""}`}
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
                    <span className="block truncate font-medium">{user.fullName}</span>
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
