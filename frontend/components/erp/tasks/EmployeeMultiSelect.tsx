"use client";

import { Check, ChevronsUpDown, X } from "lucide-react";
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
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

export type EmployeeOption = {
  id: string;
  fullName: string;
  firstName?: string | null;
  lastName?: string | null;
  employeeId: string | null;
};

export function EmployeeMultiSelect({
  options,
  value,
  onChange,
  placeholder = "Select employees",
  loading,
}: {
  options: EmployeeOption[];
  value: string[];
  onChange: (ids: string[]) => void;
  placeholder?: string;
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(
    () => options.filter((option) => value.includes(option.id)),
    [options, value],
  );

  const toggle = (id: string) => {
    onChange(value.includes(id) ? value.filter((row) => row !== id) : [...value, id]);
  };

  return (
    <div className="space-y-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            disabled={loading}
            className="flex h-10 w-full items-center justify-between rounded-lg border border-input bg-card px-3 text-left text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
          >
            <span className={cn("min-w-0 truncate", selected.length === 0 && "text-muted-foreground")}>
              {loading
                ? "Loading…"
                : selected.length === 0
                  ? placeholder
                  : `${selected.length} selected`}
            </span>
            <ChevronsUpDown className="ml-2 size-3.5 shrink-0 opacity-50" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
          <Command>
            <CommandInput placeholder="Search employee…" />
            <CommandList>
              <CommandEmpty>No employees found.</CommandEmpty>
              <CommandGroup>
                {options.map((option) => {
                  const checked = value.includes(option.id);
                  return (
                    <CommandItem
                      key={option.id}
                      value={`${formatStaffCardName(option)} ${option.employeeId ?? ""}`}
                      onSelect={() => toggle(option.id)}
                    >
                      <Check
                        className={cn(
                          "mr-2 size-4 shrink-0",
                          checked ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{formatStaffCardName(option)}</span>
                        {option.employeeId ? (
                          <span className="block truncate text-[11px] text-muted-foreground">
                            {option.employeeId}
                          </span>
                        ) : null}
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((option) => (
            <span
              key={option.id}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-muted/60 px-2.5 py-1 text-[11px] dark:border-border"
            >
              {formatStaffCardName(option)}
              <button
                type="button"
                onClick={() => toggle(option.id)}
                className="hover:text-rose-600"
                aria-label={`Remove ${formatStaffCardName(option)}`}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
