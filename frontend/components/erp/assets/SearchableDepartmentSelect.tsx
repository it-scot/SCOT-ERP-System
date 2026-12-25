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
import type { Department } from "@/lib/departments";
import { cn } from "@/lib/utils";

export function SearchableDepartmentSelect({
  departments,
  value,
  onChange,
  loading,
  className,
  allowAll = true,
  placeholder = "Select department…",
}: {
  departments: Department[];
  value: string;
  onChange: (departmentId: string) => void;
  loading?: boolean;
  className?: string;
  allowAll?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const active = useMemo(
    () => departments.filter((department) => department.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [departments],
  );
  const selected = active.find((department) => department.id === value) ?? null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label="Select department"
          className={cn(
            "flex h-9 min-w-[160px] items-center justify-between rounded-lg border border-input bg-card px-3 text-left text-xs outline-none focus:ring-2 focus:ring-ring",
            className,
          )}
        >
          <span className={cn("min-w-0 truncate", !selected && "text-muted-foreground")}>
            {selected
              ? selected.name
              : allowAll && value === "ALL"
                ? "All Departments"
                : loading
                  ? "Loading departments…"
                  : placeholder}
          </span>
          <ChevronsUpDown className="ml-2 size-3.5 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[220px] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search departments…" />
          <CommandList>
            <CommandEmpty>No departments found.</CommandEmpty>
            <CommandGroup>
              {allowAll && (
                <CommandItem
                  value="all departments"
                  onSelect={() => {
                    onChange("ALL");
                    setOpen(false);
                  }}
                >
                  <Check className={cn("mr-2 size-4 shrink-0", value === "ALL" ? "opacity-100" : "opacity-0")} />
                  All Departments
                </CommandItem>
              )}
              {active.map((department) => (
                <CommandItem
                  key={department.id}
                  value={`${department.name} ${department.code ?? ""}`}
                  onSelect={() => {
                    onChange(department.id);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 size-4 shrink-0",
                      value === department.id ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{department.name}</span>
                    {department.code ? (
                      <span className="block text-[11px] text-muted-foreground">{department.code}</span>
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
