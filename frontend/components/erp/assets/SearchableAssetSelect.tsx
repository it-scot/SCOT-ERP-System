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
import type { Asset } from "@/lib/assets";
import { cn } from "@/lib/utils";

export function SearchableAssetSelect({
  assets,
  value,
  onChange,
  placeholder = "Search available assets…",
  emptyText = "No available assets found.",
}: {
  assets: Asset[];
  value: string;
  onChange: (assetId: string) => void;
  placeholder?: string;
  emptyText?: string;
}) {
  const [open, setOpen] = useState(false);
  const available = useMemo(
    () => assets.filter((asset) => asset.status === "AVAILABLE"),
    [assets],
  );
  const selected = available.find((asset) => asset.id === value) ?? null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          className="flex h-10 w-full items-center justify-between rounded-lg border border-input bg-card px-3 text-left text-sm outline-none focus:ring-2 focus:ring-ring"
        >
          <span className={cn("min-w-0 truncate", !selected && "text-muted-foreground")}>
            {selected ? (
              <>
                <span className="font-mono text-xs">{selected.assetCode}</span>
                <span className="text-muted-foreground"> · </span>
                {selected.name}
              </>
            ) : (
              placeholder
            )}
          </span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search code, name, or type…" />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              {available.map((asset) => (
                <CommandItem
                  key={asset.id}
                  value={`${asset.assetCode} ${asset.name} ${asset.type} ${asset.brand} ${asset.model}`}
                  onSelect={() => {
                    onChange(asset.id);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 size-4 shrink-0",
                      value === asset.id ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      <span className="font-mono text-xs">{asset.assetCode}</span>
                      <span className="text-muted-foreground"> · </span>
                      {asset.name}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {asset.type}
                      {asset.brand ? ` · ${asset.brand}` : ""}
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
