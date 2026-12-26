"use client";

import { Building2, Check, ChevronsUpDown, DoorOpen } from "lucide-react";
import { useId, useMemo, useState } from "react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ClassroomSummary } from "@/lib/bookings";
import { cn } from "@/lib/utils";

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function SearchableRoomSelect({
  classrooms,
  value,
  onChange,
  buildingFilter = "ALL",
  loading,
  className,
  placeholder = "Select room (Building 1 / Building 2)…",
}: {
  classrooms: ClassroomSummary[];
  value: string;
  onChange: (classroomId: string) => void;
  buildingFilter?: string;
  loading?: boolean;
  className?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();

  const activeRooms = useMemo(
    () =>
      classrooms
        .filter((room) => room.isActive)
        .filter(
          (room) =>
            buildingFilter === "ALL" ||
            room.location.trim().toLowerCase() === buildingFilter.trim().toLowerCase(),
        )
        .sort((a, b) => {
          const byLoc = collator.compare(a.location, b.location);
          return byLoc !== 0 ? byLoc : collator.compare(a.name, b.name);
        }),
    [buildingFilter, classrooms],
  );

  const groupedByBuilding = useMemo(() => {
    const map = new Map<string, ClassroomSummary[]>();
    for (const room of activeRooms) {
      const building = room.location.trim() || "Campus";
      const list = map.get(building);
      if (list) list.push(room);
      else map.set(building, [room]);
    }
    return Array.from(map.entries()).sort((a, b) => collator.compare(a[0], b[0]));
  }, [activeRooms]);

  const selected = useMemo(
    () => classrooms.find((room) => room.id === value) ?? null,
    [classrooms, value],
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-label="Select room"
          className={cn(
            "flex h-10 w-full items-center justify-between rounded-lg border border-input bg-card px-3 text-left text-sm outline-none focus:ring-2 focus:ring-ring",
            className,
          )}
        >
          <span className={cn("flex min-w-0 items-center gap-2 truncate", !selected && "text-muted-foreground")}>
            {selected ? (
              <>
                <DoorOpen className="size-3.5 shrink-0 text-steel" />
                <span className="truncate font-medium text-foreground">{selected.name}</span>
                {selected.location && (
                  <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-border dark:bg-muted dark:text-slate-300">
                    {selected.location}
                  </span>
                )}
              </>
            ) : loading ? (
              "Loading rooms…"
            ) : (
              placeholder
            )}
          </span>
          <ChevronsUpDown className="ml-2 size-3.5 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] min-w-[260px] p-0"
        align="start"
      >
        <Command>
          <CommandInput placeholder="Search room or building…" />
          <CommandList id={listId}>
            <CommandEmpty>No active rooms found.</CommandEmpty>
            {groupedByBuilding.map(([building, rooms]) => (
              <CommandGroup
                key={building}
                heading={
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="size-3 text-steel" />
                    {building} ({rooms.length})
                  </span>
                }
              >
                {rooms.map((room) => (
                  <CommandItem
                    key={room.id}
                    value={`${room.name} ${room.location}`}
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
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{room.name}</span>
                      <span className="block text-[11px] text-muted-foreground">
                        {room.location}
                        {room.seats > 0 ? ` · ${room.seats} seats` : ""}
                      </span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
