"use client";

import { Check, ChevronsUpDown } from "lucide-react";
import { useState } from "react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SRI_LANKA_BANKS } from "@/lib/sri-lanka-banks";
import { cn } from "@/lib/utils";

export function BankNameSelect({
  value,
  onChange,
  placeholder = "Search bank…",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const banks =
    value && !SRI_LANKA_BANKS.includes(value as (typeof SRI_LANKA_BANKS)[number])
      ? [value, ...SRI_LANKA_BANKS]
      : [...SRI_LANKA_BANKS];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          className="flex h-9 w-full items-center justify-between rounded-lg border border-input bg-card px-3 text-left text-sm outline-none focus:ring-2 focus:ring-ring"
        >
          <span className={cn("min-w-0 truncate", !value && "text-slate-400 dark:text-slate-500")}>
            {value || placeholder}
          </span>
          <ChevronsUpDown className="ml-2 size-3.5 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search bank…" />
          <CommandList>
            <CommandEmpty>No bank found.</CommandEmpty>
            <CommandGroup>
              {value ? (
                <CommandItem
                  value="__clear__"
                  onSelect={() => {
                    onChange("");
                    setOpen(false);
                  }}
                >
                  <span className="text-muted-foreground">Clear selection</span>
                </CommandItem>
              ) : null}
              {banks.map((bank) => (
                <CommandItem
                  key={bank}
                  value={bank}
                  onSelect={() => {
                    onChange(bank);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 size-4 shrink-0",
                      value === bank ? "opacity-100" : "opacity-0",
                    )}
                  />
                  {bank}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
