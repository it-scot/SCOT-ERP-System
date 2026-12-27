"use client";

import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  Copy,
  Eye,
  History,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GoogleMeetIcon } from "@/components/erp/workspace/GoogleIcons";
import { ScheduleMeetingDialog } from "@/components/erp/workspace/ScheduleMeetingDialog";
import { useWorkspaceMeetings } from "@/hooks/use-workspace";
import {
  formatWorkspaceDate,
  formatWorkspaceTime,
  type WorkspaceMeeting,
} from "@/lib/workspace";
import { cn } from "@/lib/utils";

export function WorkspaceMeetPanel({
  userId,
  onCreateMeeting,
  onUpdateMeeting,
  onCancelMeeting,
  onSyncMeetings,
  busy,
}: {
  userId: string | null;
  onCreateMeeting: Parameters<typeof ScheduleMeetingDialog>[0]["onSubmit"];
  onUpdateMeeting: (
    id: string,
    payload: Parameters<Parameters<typeof ScheduleMeetingDialog>[0]["onSubmit"]>[0],
  ) => Promise<unknown>;
  onCancelMeeting: (id: string) => Promise<unknown>;
  onSyncMeetings: () => Promise<void>;
  busy: boolean;
}) {
  const meetingsQuery = useWorkspaceMeetings(userId, Boolean(userId));
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<WorkspaceMeeting | null>(null);
  const [detailMeeting, setDetailMeeting] = useState<WorkspaceMeeting | null>(null);
  const [cancellingMeeting, setCancellingMeeting] =
    useState<WorkspaceMeeting | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const upcoming = meetingsQuery.data?.upcoming ?? [];
  const past = meetingsQuery.data?.past ?? [];
  const permissionNotice = meetingsQuery.data?.permissionNotice ?? null;

  const copyMeetUrl = (meeting: WorkspaceMeeting) => {
    if (!meeting.meetUrl || !navigator.clipboard?.writeText) return;
    void navigator.clipboard
      .writeText(meeting.meetUrl)
      .then(() => {
        setCopiedId(meeting.id);
        window.setTimeout(() => setCopiedId(null), 1800);
      })
      .catch(() => {
        // Ignore clipboard permission denials on non-HTTPS origins
      });
  };

  return (
    <div className="space-y-6">
      {/* Action Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 dark:bg-emerald-950/50">
            <GoogleMeetIcon className="size-6" />
          </span>
          <div>
            <h3 className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
              Google Meet Meetings
            </h3>
            <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
              Schedule meetings with automatic Meet links and view them on your Overview Page Calendar (in green).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy || meetingsQuery.isFetching}
            onClick={() => void onSyncMeetings()}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw
              className={cn("size-3.5", meetingsQuery.isFetching && "animate-spin")}
            />
            Sync
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingMeeting(null);
              setScheduleOpen(true);
            }}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
          >
            <Plus className="size-4" />
            Schedule Google Meet
          </button>
        </div>
      </div>

      {permissionNotice && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p>{permissionNotice}</p>
        </div>
      )}

      {meetingsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white/70 dark:border-slate-800 dark:bg-slate-900/60"
            />
          ))}
        </div>
      ) : meetingsQuery.isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-6 text-center dark:border-rose-900 dark:bg-rose-950/40">
          <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">
            Could not load Google Meet meetings
          </p>
          <p className="mt-1 text-xs text-rose-600 dark:text-rose-300">
            {meetingsQuery.error instanceof Error
              ? meetingsQuery.error.message
              : "Please check your Google connection and try again."}
          </p>
          <button
            type="button"
            onClick={() => void meetingsQuery.refetch()}
            className="mt-3 cursor-pointer rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {/* A. Upcoming Meetings */}
          <section className="space-y-3">
            <h4 className="flex items-center gap-2 font-sans text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <Video className="size-4" />
              Upcoming Meetings ({upcoming.length})
            </h4>

            {upcoming.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-10 text-center dark:border-slate-800 dark:bg-slate-900/40">
                <GoogleMeetIcon className="mb-3 size-9 opacity-80" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  No upcoming Google Meet meetings
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Click &quot;Schedule Google Meet&quot; to create a meeting and send invitations.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                {upcoming.map((meeting) => (
                  <div
                    key={meeting.id}
                    className="flex flex-col justify-between rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs transition hover:border-emerald-300 hover:shadow-md dark:border-emerald-900/70 dark:bg-slate-900"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h5 className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                            {meeting.title}
                          </h5>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            Organizer:{" "}
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {meeting.organizerName ??
                                meeting.organizerEmail ??
                                "Google Account"}
                            </span>
                          </p>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase",
                            meeting.displayStatus === "In Progress"
                              ? "bg-emerald-600 text-white"
                              : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800",
                          )}
                        >
                          {meeting.displayStatus}
                        </span>
                      </div>

                      {meeting.description && (
                        <p className="mt-2 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                          {meeting.description}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="size-3.5 text-emerald-600" />
                          {formatWorkspaceDate(meeting.startAt)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="size-3.5 text-emerald-600" />
                          {formatWorkspaceTime(meeting.startAt)} –{" "}
                          {formatWorkspaceTime(meeting.endAt)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="size-3.5 text-slate-400" />
                          {meeting.participants.length}{" "}
                          {meeting.participants.length === 1
                            ? "participant"
                            : "participants"}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {meeting.meetUrl && (
                          <a
                            href={meeting.meetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-700"
                          >
                            <Video className="size-3.5" />
                            Join Meeting
                          </a>
                        )}
                        {meeting.meetUrl && (
                          <button
                            type="button"
                            onClick={() => copyMeetUrl(meeting)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            {copiedId === meeting.id ? (
                              <>
                                <Check className="size-3.5 text-emerald-600" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="size-3.5" />
                                Copy Link
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="View meeting details"
                          onClick={() => setDetailMeeting(meeting)}
                          className="grid size-8 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800"
                        >
                          <Eye className="size-3.5" />
                        </button>
                        {meeting.isOrganizer && (
                          <>
                            <button
                              type="button"
                              aria-label="Edit meeting"
                              onClick={() => {
                                setEditingMeeting(meeting);
                                setScheduleOpen(true);
                              }}
                              className="grid size-8 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-700 dark:hover:bg-slate-800"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Cancel meeting"
                              onClick={() => setCancellingMeeting(meeting)}
                              className="grid size-8 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* B. Previous Meetings (Visually muted/dull historical cards) */}
          <section className="space-y-3">
            <h4 className="flex items-center gap-2 font-sans text-xs font-bold uppercase tracking-wider text-slate-500">
              <History className="size-4" />
              Previous Meetings ({past.length})
            </h4>

            {past.length === 0 ? (
              <p className="rounded-2xl border border-slate-200/70 bg-slate-50/60 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40">
                Completed and past Google Meet records will appear here automatically after their scheduled end time.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {past.map((meeting) => (
                  <div
                    key={meeting.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200/75 bg-slate-100/70 p-4 opacity-80 saturate-50 transition hover:opacity-95 dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h5 className="font-sans text-sm font-semibold text-slate-700 dark:text-slate-300">
                            {meeting.title}
                          </h5>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Organizer:{" "}
                            {meeting.organizerName ??
                              meeting.organizerEmail ??
                              "Google Account"}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold",
                            meeting.displayStatus === "Cancelled"
                              ? "bg-rose-100/80 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                              : "bg-slate-200/90 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
                          )}
                        >
                          {meeting.displayStatus}
                        </span>
                      </div>

                      {meeting.description && (
                        <p className="mt-2 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                          {meeting.description}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="size-3.5" />
                          {formatWorkspaceDate(meeting.startAt)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="size-3.5" />
                          {formatWorkspaceTime(meeting.startAt)} –{" "}
                          {formatWorkspaceTime(meeting.endAt)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="size-3.5" />
                          {meeting.participants.length} participants
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex justify-end border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setDetailMeeting(meeting)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Eye className="size-3.5" />
                        View Record
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Schedule / Edit Dialog */}
      <ScheduleMeetingDialog
        open={scheduleOpen}
        onOpenChange={(open) => {
          setScheduleOpen(open);
          if (!open) setEditingMeeting(null);
        }}
        editing={editingMeeting}
        busy={busy}
        onSubmit={(payload) =>
          editingMeeting
            ? onUpdateMeeting(editingMeeting.id, payload)
            : onCreateMeeting(payload)
        }
      />

      {/* Meeting Detail Dialog */}
      <Dialog
        open={Boolean(detailMeeting)}
        onOpenChange={(open) => !open && setDetailMeeting(null)}
      >
        <DialogContent className="sm:max-w-md dark:border-slate-700 dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle>{detailMeeting?.title}</DialogTitle>
            <DialogDescription>
              {detailMeeting
                ? `${formatWorkspaceDate(detailMeeting.startAt)} · ${formatWorkspaceTime(detailMeeting.startAt)} – ${formatWorkspaceTime(detailMeeting.endAt)} (Asia/Colombo)`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {detailMeeting && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950/60">
                <span className="text-slate-500">Status</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {detailMeeting.displayStatus}
                </span>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950/60">
                <p className="text-slate-500">Organizer</p>
                <p className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                  {detailMeeting.organizerName
                    ? `${detailMeeting.organizerName} (${detailMeeting.organizerEmail})`
                    : detailMeeting.organizerEmail ?? "—"}
                </p>
              </div>
              {detailMeeting.description && (
                <div>
                  <p className="font-semibold text-slate-600 dark:text-slate-300">
                    Description
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                    {detailMeeting.description}
                  </p>
                </div>
              )}
              {detailMeeting.notes && (
                <div>
                  <p className="font-semibold text-slate-600 dark:text-slate-300">
                    Notes
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                    {detailMeeting.notes}
                  </p>
                </div>
              )}
              <div>
                <p className="font-semibold text-slate-600 dark:text-slate-300">
                  Participants ({detailMeeting.participants.length})
                </p>
                {detailMeeting.participants.length === 0 ? (
                  <p className="mt-1 text-slate-400">No external participants listed.</p>
                ) : (
                  <ul className="mt-1.5 max-h-36 space-y-1 overflow-y-auto">
                    {detailMeeting.participants.map((p) => (
                      <li
                        key={p.email}
                        className="flex items-center justify-between rounded-lg border border-slate-200/70 px-2.5 py-1.5 dark:border-slate-800"
                      >
                        <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                          {p.displayName ? `${p.displayName} (${p.email})` : p.email}
                        </span>
                        {p.responseStatus && (
                          <span className="ml-2 shrink-0 text-[10px] capitalize text-slate-400">
                            {p.responseStatus}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <button
              type="button"
              onClick={() => setDetailMeeting(null)}
              className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Close
            </button>
            {detailMeeting && !detailMeeting.isPast && detailMeeting.meetUrl && (
              <a
                href={detailMeeting.meetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Video className="size-3.5" />
                Join Google Meet
              </a>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Meeting Confirm Dialog */}
      <Dialog
        open={Boolean(cancellingMeeting)}
        onOpenChange={(open) => {
          if (!open) {
            setCancellingMeeting(null);
            setCancelError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md dark:border-slate-700 dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle>Cancel Google Meet?</DialogTitle>
            <DialogDescription>
              This will cancel{" "}
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {cancellingMeeting?.title}
              </span>{" "}
              in Google Calendar, notify participants, and remove it from your Overview Calendar.
            </DialogDescription>
          </DialogHeader>
          {cancelError && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              {cancelError}
            </p>
          )}
          <DialogFooter>
            <button
              type="button"
              onClick={() => {
                setCancellingMeeting(null);
                setCancelError(null);
              }}
              className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Keep Meeting
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (!cancellingMeeting) return;
                setCancelError(null);
                try {
                  await onCancelMeeting(cancellingMeeting.id);
                  setCancellingMeeting(null);
                } catch (err) {
                  setCancelError(
                    err instanceof Error
                      ? err.message
                      : "Could not cancel meeting.",
                  );
                }
              }}
              className="h-9 cursor-pointer rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              Cancel Meeting
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
