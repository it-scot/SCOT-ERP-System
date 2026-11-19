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
import { formatRoomLabel, type ClassroomRoom } from "@/lib/classroom";
import { cn } from "@/lib/utils";

export function SearchableRoomSelect({
  rooms,
  value,
  onChange,
  loading,
  disabled,
  placeholder = "All rooms",
  emptyText = "No rooms found.",
}: {
  rooms: ClassroomRoom[];
  value: string;
  onChange: (roomId: string) => void;
  loading?: boolean;
  disabled?: boolean;
  placeholder?: string;
  emptyText?: string;
}) {
  const [open, setOpen] = useState(false);
  const activeRooms = useMemo(
    () => rooms.filter((room) => room.isActive),
    [rooms],
  );
  const selected = activeRooms.find((room) => room.id === value) ?? null;

  return (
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
          className="flex h-9 w-full min-w-[10rem] items-center justify-between gap-1 rounded-lg border border-slate-200/80 bg-white/90 px-3 text-left text-xs text-slate-700 outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 dark:border-border dark:bg-card/90 dark:text-slate-200"
        >
          <span className={cn("min-w-0 truncate", !selected && "text-muted-foreground")}>
            {selected
              ? formatRoomLabel(selected)
              : loading
                ? "Loading rooms…"
                : placeholder}
          </span>
          <span className="flex shrink-0 items-center gap-0.5">
            {selected && !disabled ? (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear room"
                className="rounded p-0.5 hover:bg-muted"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    onChange("");
                  }
                }}
              >
                <X className="size-3.5 opacity-60" />
              </span>
            ) : null}
            <ChevronsUpDown className="size-3.5 opacity-50" />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="z-[100] w-[var(--radix-popover-trigger-width)] min-w-[16rem] p-0"
        align="start"
      >
        <Command>
          <CommandInput placeholder="Search building or room…" />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              <CommandItem
                value="all rooms"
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
                All rooms
              </CommandItem>
              {activeRooms.map((room) => (
                <CommandItem
                  key={room.id}
                  value={`${room.building} ${room.name} ${room.capacity}`}
                  onSelect={() => {
                    onChange(room.id);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 size-4 shrink-0",
                      value === room.id ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {formatRoomLabel(room)}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      Capacity {room.capacity}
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
