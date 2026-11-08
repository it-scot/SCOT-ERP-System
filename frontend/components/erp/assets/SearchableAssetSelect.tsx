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
import type { Asset } from "@/lib/assets";
import { cn } from "@/lib/utils";

type SingleProps = {
  multiple?: false;
  value: string;
  onChange: (assetId: string) => void;
};

type MultiProps = {
  multiple: true;
  value: string[];
  onChange: (assetIds: string[]) => void;
};

type CommonProps = {
  assets: Asset[];
  placeholder?: string;
  emptyText?: string;
};

export function SearchableAssetSelect(props: CommonProps & (SingleProps | MultiProps)) {
  const {
    assets,
    placeholder = "Search available assets…",
    emptyText = "No available assets found.",
  } = props;
  const multiple = props.multiple === true;
  const [open, setOpen] = useState(false);

  const available = useMemo(
    () => assets.filter((asset) => asset.status === "AVAILABLE"),
    [assets],
  );

  const selectedIds = multiple ? props.value : props.value ? [props.value] : [];
  const selectedAssets = available.filter((asset) => selectedIds.includes(asset.id));

  const toggle = (assetId: string) => {
    if (multiple) {
      const next = selectedIds.includes(assetId)
        ? selectedIds.filter((id) => id !== assetId)
        : [...selectedIds, assetId];
      props.onChange(next);
      return;
    }
    props.onChange(assetId);
    setOpen(false);
  };

  const remove = (assetId: string) => {
    if (!multiple) return;
    props.onChange(selectedIds.filter((id) => id !== assetId));
  };

  const clearAll = () => {
    if (multiple) props.onChange([]);
  };

  return (
    <div className="space-y-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            className="flex min-h-10 w-full items-center justify-between rounded-lg border border-input bg-card px-3 py-2 text-left text-sm outline-none focus:ring-2 focus:ring-ring"
          >
            <span className={cn("min-w-0 flex-1 truncate", selectedAssets.length === 0 && "text-muted-foreground")}>
              {multiple ? (
                selectedAssets.length === 0 ? (
                  placeholder
                ) : (
                  <span>
                    {selectedAssets.length} asset{selectedAssets.length === 1 ? "" : "s"} selected
                  </span>
                )
              ) : selectedAssets[0] ? (
                <>
                  <span className="font-mono text-xs">{selectedAssets[0].assetCode}</span>
                  <span className="text-muted-foreground"> · </span>
                  {selectedAssets[0].name}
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
                {available.map((asset) => {
                  const checked = selectedIds.includes(asset.id);
                  return (
                    <CommandItem
                      key={asset.id}
                      value={`${asset.assetCode} ${asset.name} ${asset.type} ${asset.brand} ${asset.model}`}
                      onSelect={() => toggle(asset.id)}
                    >
                      <Check
                        className={cn(
                          "mr-2 size-4 shrink-0",
                          checked ? "opacity-100" : "opacity-0",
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
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {multiple && selectedAssets.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="font-sans text-[11px] text-slate-500">
              {selectedAssets.length} selected
            </p>
            <button
              type="button"
              onClick={clearAll}
              className="text-[11px] font-medium text-steel hover:underline"
            >
              Clear all
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {selectedAssets.map((asset) => (
              <span
                key={asset.id}
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200"
              >
                <span className="truncate">
                  <span className="font-mono">{asset.assetCode}</span>
                  <span className="opacity-70"> · {asset.name}</span>
                </span>
                <button
                  type="button"
                  onClick={() => remove(asset.id)}
                  className="grid size-4 shrink-0 place-items-center rounded-full hover:bg-blue-100 dark:hover:bg-blue-900/60"
                  aria-label={`Remove ${asset.assetCode}`}
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
