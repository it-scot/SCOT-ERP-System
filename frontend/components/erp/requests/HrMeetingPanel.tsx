"use client";

import { AlertTriangle, CalendarDays, Clock3, Handshake, MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useHrMeetingAvailability } from "@/hooks/use-staff-requests";
import { cn } from "@/lib/utils";

export type HrMeetingForm = {
  meetingDate: string;
  meetingTime: string;
  meetingEndTime: string;
  reason: string;
};

export function HrMeetingPanel({
  actorUserId,
  departmentName,
  form,
  onChange,
}: {
  actorUserId: string;
  departmentName?: string | null;
  form: HrMeetingForm;
  onChange: (next: HrMeetingForm) => void;
}) {
  const availability = useHrMeetingAvailability(
    actorUserId,
    form.meetingDate || null,
  );
  const blockedReason = availability.data?.blockedReason ?? null;
  const selectedBusy =
    Boolean(blockedReason) ||
    (availability.data?.booked ?? []).some((slot) => {
      if (!form.meetingDate || !form.meetingTime || !form.meetingEndTime) return false;
      return form.meetingTime < slot.end && form.meetingEndTime > slot.start;
    });

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-[#071b3c]/10 bg-gradient-to-br from-[#071b3c] via-[#0d2a5c] to-[#224c94] p-4 text-white shadow-sm dark:border-border">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#f4b700] text-[#071b3c]">
            <Handshake className="size-5" />
          </span>
          <div>
            <p className="font-sans text-sm font-bold tracking-tight">Meet with HR Manager</p>
            <p className="mt-1 font-sans text-xs text-white/80">
              Choose a free Boardroom slot. The meeting is added to your calendar, Sheran’s calendar,
              and the HR calendar.
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1">
            <MapPin className="size-3.5 text-[#f4b700]" />
            Boardroom
          </span>
          {departmentName ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1">
              {departmentName}
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Meeting date">
          <Input
            type="date"
            value={form.meetingDate}
            onChange={(event) => onChange({ ...form, meetingDate: event.target.value })}
          />
        </Field>
        <Field label="Start time">
          <Input
            type="time"
            value={form.meetingTime}
            onChange={(event) => onChange({ ...form, meetingTime: event.target.value })}
          />
        </Field>
        <Field label="End time">
          <Input
            type="time"
            value={form.meetingEndTime}
            onChange={(event) => onChange({ ...form, meetingEndTime: event.target.value })}
          />
        </Field>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-border dark:bg-muted/30">
        <div className="mb-2 flex items-center gap-2">
          <CalendarDays className="size-4 text-[#224c94] dark:text-primary" />
          <p className="font-sans text-xs font-semibold text-slate-800 dark:text-slate-100">
            Boardroom availability
          </p>
        </div>
        {!form.meetingDate ? (
          <p className="font-sans text-xs text-slate-500">Pick a date to see free and booked times.</p>
        ) : availability.isLoading ? (
          <div className="h-16 animate-pulse rounded-xl bg-muted" />
        ) : availability.isError ? (
          <p className="font-sans text-xs text-rose-600">Could not load Boardroom availability.</p>
        ) : blockedReason ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{blockedReason}</span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(availability.data?.slots ?? []).map((slot) => (
              <button
                key={`${slot.start}-${slot.end}`}
                type="button"
                disabled={!slot.available}
                onClick={() =>
                  onChange({
                    ...form,
                    meetingTime: slot.start,
                    meetingEndTime: slot.end,
                  })
                }
                className={cn(
                  "rounded-xl border px-2 py-2 text-left font-sans text-[11px] font-medium transition",
                  slot.available
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:scale-[1.02] dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : "cursor-not-allowed border-slate-200 bg-white text-slate-400 dark:border-border dark:bg-card",
                  form.meetingTime === slot.start &&
                    form.meetingEndTime === slot.end &&
                    slot.available &&
                    "ring-2 ring-[#f4b700]",
                )}
              >
                <span className="flex items-center gap-1">
                  <Clock3 className="size-3" />
                  {slot.start}–{slot.end}
                </span>
                <span className="mt-0.5 block text-[10px] uppercase tracking-wide">
                  {slot.available ? "Available" : "Booked"}
                </span>
              </button>
            ))}
          </div>
        )}
        {selectedBusy ? (
          <p className="mt-2 font-sans text-xs text-rose-600">
            That time overlaps another Boardroom booking. Choose an available slot.
          </p>
        ) : null}
      </div>

      <Field label="Reason for meeting">
        <Textarea
          value={form.reason}
          onChange={(event) => onChange({ ...form, reason: event.target.value })}
        />
      </Field>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
