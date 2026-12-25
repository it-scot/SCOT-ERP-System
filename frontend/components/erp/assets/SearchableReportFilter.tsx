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
import { cn } from "@/lib/utils";

export type ReportFilterOption = {
  id: string;
  label: string;
  detail?: string;
  searchText?: string;
};

export function SearchableReportFilter({
  options,
  value,
  onChange,
  allLabel = "All",
  placeholder = "Search…",
  emptyText = "No matches.",
  loading,
  className,
}: {
  options: ReportFilterOption[];
  value: string;
  onChange: (id: string) => void;
  allLabel?: string;
  placeholder?: string;
  emptyText?: string;
  loading?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(
    () => (value === "ALL" ? null : options.find((option) => option.id === value) ?? null),
    [options, value],
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          disabled={loading}
          className={cn(
            "flex h-9 w-full min-w-0 items-center justify-between rounded-lg border border-input bg-card px-3 text-left text-xs outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 sm:w-auto sm:min-w-[180px] sm:max-w-[260px]",
            className,
          )}
        >
          <span className={cn("min-w-0 truncate", !selected && value !== "ALL" && "text-muted-foreground")}>
            {loading
              ? "Loading…"
              : selected
                ? selected.label
                : value === "ALL"
                  ? allLabel
                  : placeholder}
          </span>
          <ChevronsUpDown className="ml-2 size-3.5 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[min(260px,calc(100vw-2rem))] max-w-[320px] p-0" align="start">
        <Command>
          <CommandInput placeholder={placeholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              <CommandItem
                value={`${allLabel} all`}
                onSelect={() => {
                  onChange("ALL");
                  setOpen(false);
                }}
              >
                <Check
                  className={cn(
                    "mr-2 size-4 shrink-0",
                    value === "ALL" ? "opacity-100" : "opacity-0",
                  )}
                />
                <span className="font-medium">{allLabel}</span>
              </CommandItem>
              {options.map((option) => (
                <CommandItem
                  key={option.id}
                  value={option.searchText ?? `${option.label} ${option.detail ?? ""}`}
                  onSelect={() => {
                    onChange(option.id);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 size-4 shrink-0",
                      value === option.id ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{option.label}</span>
                    {option.detail ? (
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {option.detail}
                      </span>
                    ) : null}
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
