"use client";

import { Calendar, Clock, ExternalLink, GraduationCap, Users, Video } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatWorkspaceDate,
  formatWorkspaceTime,
  type WorkspaceCalendarEvent,
} from "@/lib/workspace";
import { cn } from "@/lib/utils";

function sourceMeta(sourceType: WorkspaceCalendarEvent["sourceType"]) {
  if (sourceType === "GOOGLE_CLASSROOM") {
    return {
      label: "Google Classroom",
      badge:
        "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-800",
      cta: "Open in Google Classroom",
      ctaCls: "bg-indigo-600 hover:bg-indigo-700 text-white",
      Icon: GraduationCap,
    };
  }
  if (sourceType === "GOOGLE_MEET") {
    return {
      label: "Google Meet",
      badge:
        "bg-green-100 text-green-800 border-green-200 dark:bg-green-950/70 dark:text-green-200 dark:border-green-800",
      cta: "Join Google Meet",
      ctaCls: "bg-green-600 hover:bg-green-700 text-white",
      Icon: Video,
    };
  }
  return {
    label: "Google Calendar",
    badge:
      "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-200 dark:border-cyan-800",
    cta: "Open in Google Calendar",
    ctaCls: "bg-cyan-600 hover:bg-cyan-700 text-white",
    Icon: Calendar,
  };
}

export function WorkspaceCalendarEventDialog({
  event,
  onClose,
}: {
  event: WorkspaceCalendarEvent | null;
  onClose: () => void;
}) {
  const meta = event ? sourceMeta(event.sourceType) : null;
  const Icon = meta?.Icon ?? Calendar;

  return (
    <Dialog open={Boolean(event)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        data-booking-detail-dialog
        overlayClassName="z-[115]"
        className="z-[120] flex max-h-[min(40rem,calc(100dvh-2rem))] flex-col overflow-hidden sm:max-w-md dark:border-slate-700 dark:bg-slate-900"
      >
        {event && meta && (
          <>
            <DialogHeader>
              <div className="mb-1.5 flex items-center gap-2">
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                    meta.badge,
                  )}
                >
                  <Icon className="size-3" />
                  {meta.label}
                </span>
                {event.courseName && (
                  <span className="truncate text-xs font-medium text-slate-500">
                    {event.courseName}
                  </span>
                )}
              </div>
              <DialogTitle className="font-sans text-base font-bold text-slate-900 dark:text-slate-100">
                {event.title}
              </DialogTitle>
              <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="size-3.5" />
                  {formatWorkspaceDate(event.startAt)}
                </span>
                {!event.allDay && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" />
                    {event.sourceType === "GOOGLE_CLASSROOM"
                      ? `Due ${formatWorkspaceTime(event.endAt)}`
                      : `${formatWorkspaceTime(event.startAt)} – ${formatWorkspaceTime(event.endAt)}`}
                  </span>
                )}
                {event.allDay && <span>All day</span>}
              </DialogDescription>
            </DialogHeader>

            <div className="custom-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto pr-1 text-xs">
              {event.organizerEmail && (
                <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950/60">
                  <span className="text-slate-500">Organizer: </span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {event.organizerEmail}
                  </span>
                </div>
              )}

              {event.description && (
                <div>
                  <p className="font-semibold text-slate-600 dark:text-slate-300">
                    Description
                  </p>
                  <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                    {event.description}
                  </p>
                </div>
              )}

              {event.participants.length > 0 && (
                <div>
                  <p className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                    <Users className="size-3.5" />
                    Participants ({event.participants.length})
                  </p>
                  <ul className="mt-1.5 max-h-32 space-y-1 overflow-y-auto">
                    {event.participants.map((p) => (
                      <li
                        key={p.email}
                        className="truncate rounded-lg border border-slate-200/70 px-2.5 py-1 text-slate-700 dark:border-slate-800 dark:text-slate-200"
                      >
                        {p.displayName ? `${p.displayName} (${p.email})` : p.email}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <DialogFooter>
              <button
                type="button"
                onClick={onClose}
                className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Close
              </button>
              {event.externalUrl && (
                <a
                  href={event.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold transition",
                    meta.ctaCls,
                  )}
                >
                  {meta.cta}
                  <ExternalLink className="size-3.5" />
                </a>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
