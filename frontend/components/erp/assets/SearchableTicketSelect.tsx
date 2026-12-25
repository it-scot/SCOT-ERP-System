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

export type TicketOption = {
  id: string;
  ticketNo: string;
  title: string;
  status: string;
};

const ACTIVE = new Set(["OPEN", "IN_PROGRESS", "REOPENED"]);

export function SearchableTicketSelect({
  tickets,
  value,
  onChange,
  loading,
}: {
  tickets: TicketOption[];
  value: string;
  onChange: (ticketId: string) => void;
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const activeTickets = useMemo(
    () => tickets.filter((ticket) => ACTIVE.has(ticket.status)),
    [tickets],
  );
  const selected = activeTickets.find((ticket) => ticket.id === value) ?? null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          className="flex h-10 w-full items-center justify-between rounded-lg border border-input bg-card px-3 text-left text-sm outline-none focus:ring-2 focus:ring-ring"
        >
          <span className={cn("truncate", !selected && "text-muted-foreground")}>
            {selected
              ? `${selected.ticketNo} · ${selected.title}`
              : loading
                ? "Loading tickets…"
                : "Search active tickets…"}
          </span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command>
          <CommandInput placeholder="Type ticket number or title…" />
          <CommandList>
            <CommandEmpty>No active tickets found.</CommandEmpty>
            <CommandGroup>
              <CommandItem
                value="none"
                onSelect={() => {
                  onChange("");
                  setOpen(false);
                }}
              >
                <Check className={cn("mr-2 size-4 shrink-0", value ? "opacity-0" : "opacity-100")} />
                None
              </CommandItem>
              {activeTickets.map((ticket) => (
                <CommandItem
                  key={ticket.id}
                  value={`${ticket.ticketNo} ${ticket.title} ${ticket.status}`}
                  onSelect={() => {
                    onChange(ticket.id);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 size-4 shrink-0",
                      value === ticket.id ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {ticket.ticketNo} · {ticket.title}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {ticket.status.replaceAll("_", " ")}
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
