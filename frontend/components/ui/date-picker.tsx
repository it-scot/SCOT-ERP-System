"use client";

import * as React from "react";
import { format, isValid, parse } from "date-fns";
import { Calendar as CalendarIcon } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const DISPLAY_FORMAT = "dd/MM/yyyy";
const ISO_FORMAT = "yyyy-MM-dd";

function parseISODate(value?: string): Date | undefined {
  if (!value) return undefined;
  const parsed = parse(value, ISO_FORMAT, new Date());
  return isValid(parsed) ? parsed : undefined;
}

function toISODate(date: Date): string {
  return format(date, ISO_FORMAT);
}

function toDisplay(value?: string): string {
  const date = parseISODate(value);
  return date ? format(date, DISPLAY_FORMAT) : "";
}

export type DatePickerProps = {
  value?: string;
  onChange?: (value: string) => void;
  min?: string;
  max?: string;
  id?: string;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
};

export function DatePicker({
  value = "",
  onChange,
  min,
  max,
  id,
  name,
  required,
  disabled,
  placeholder = "DD/MM/YYYY",
  className,
  "aria-label": ariaLabel,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = parseISODate(value);
  const minDate = parseISODate(min);
  const maxDate = parseISODate(max);

  const startMonth = React.useMemo(() => {
    if (minDate) return new Date(minDate.getFullYear(), 0, 1);
    const now = new Date();
    return new Date(now.getFullYear() - 100, 0, 1);
  }, [minDate]);

  const endMonth = React.useMemo(() => {
    if (maxDate) return new Date(maxDate.getFullYear(), 11, 31);
    const now = new Date();
    return new Date(now.getFullYear() + 10, 11, 31);
  }, [maxDate]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          aria-label={ariaLabel ?? placeholder}
          className={cn(
            "flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white/90 px-3 text-left text-sm text-slate-700 outline-none transition-colors hover:bg-white focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 dark:border-border dark:bg-card/90 dark:text-slate-200 dark:hover:bg-card",
            !value && "text-slate-400 dark:text-slate-500",
            className,
          )}
        >
          <span className="truncate">{toDisplay(value) || placeholder}</span>
          <CalendarIcon className="size-4 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-auto p-0 dark:border-border"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <Calendar
          mode="single"
          captionLayout="dropdown"
          selected={selected}
          defaultMonth={selected ?? minDate ?? new Date()}
          startMonth={startMonth}
          endMonth={endMonth}
          disabled={[
            ...(minDate ? [{ before: minDate }] : []),
            ...(maxDate ? [{ after: maxDate }] : []),
          ]}
          onSelect={(date) => {
            onChange?.(date ? toISODate(date) : "");
            setOpen(false);
          }}
        />
      </PopoverContent>
      {/* Keep native form validation + submit value as YYYY-MM-DD */}
      <input
        type="text"
        tabIndex={-1}
        aria-hidden
        name={name}
        value={value}
        required={required}
        readOnly
        className="pointer-events-none absolute h-0 w-0 opacity-0"
      />
    </Popover>
  );
}
