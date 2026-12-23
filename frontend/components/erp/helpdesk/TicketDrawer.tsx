"use client";

import { motion } from "framer-motion";
import { ViewDrawerChrome } from "@/components/erp/ViewDrawerChrome";
import { Download, Paperclip, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { StatusPill } from "@/components/erp/StatusPill";
import { useSubmitGuard, WriteButton } from "@/components/erp/WriteButton";
import { FeedbackDialog } from "@/components/erp/helpdesk/FeedbackDialog";
import { QueueBadge } from "@/components/erp/helpdesk/QueueBadge";
import { TicketAssignPanel } from "@/components/erp/helpdesk/TicketAssignPanel";
import { TicketChat } from "@/components/erp/helpdesk/TicketChat";
import { TicketProgress } from "@/components/erp/helpdesk/TicketProgress";
import { useAutoReadNotifications } from "@/hooks/use-notifications";
import {
  useMarkTicketRead,
  useTicket,
  useUpdateSolvingType,
  useUpdateTicketPriority,
  useUpdateTicketQueue,
  useUpdateTicketStatus,
} from "@/hooks/use-tickets";
import { downloadFromUrl } from "@/lib/profile";
import {
  formatAssignees,
  formatQueuePosition,
  formatTicketDate,
  isDiQueueStatus,
  isTicketParticipant,
  nextTicketStatus,
  raiserDepartment,
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITIES,
  TICKET_PRIORITY_LABELS,
  TICKET_SOLVING_LABELS,
  TICKET_SOLVING_TYPES,
  TICKET_STATUS_LABELS,
  type TicketListItem,
} from "@/lib/tickets";
import { formatStaffCardName } from "@/lib/users";
import type { Role } from "@/lib/users";
import { cn } from "@/lib/utils";

export function TicketDrawer({
  ticket,
  actorUserId,
  actorRole,
  onClose,
  forceFeedback = false,
  feedbackNonce,
}: {
  ticket: TicketListItem | null;
  actorUserId: string;
  actorRole: Role;
  onClose: () => void;
  forceFeedback?: boolean;
  feedbackNonce?: string | null;
}) {
  const cached = useRef<TicketListItem | null>(ticket);
  if (ticket) cached.current = ticket;
  const row = ticket ?? cached.current;
  const open = Boolean(ticket);
  useAutoReadNotifications(actorUserId, open && row ? { ticketId: row.id } : null);
  const detailQuery = useTicket(row?.id ?? null, actorUserId, actorRole);
  const updateStatus = useUpdateTicketStatus(actorUserId);
  const updateSolving = useUpdateSolvingType(actorUserId);
  const updatePriority = useUpdateTicketPriority(actorUserId);
  const updateQueue = useUpdateTicketQueue(actorUserId);
  const queueGuard = useSubmitGuard(updateQueue.isPending);
  const markRead = useMarkTicketRead(actorUserId);
  const detail = detailQuery.data;
  const status = detail?.status ?? row?.status ?? "OPEN";
  const isDi = actorRole === "DI";
  const isOpener = row?.createdById === actorUserId;
  const canChat = row
    ? isTicketParticipant(detail ?? row, actorUserId, actorRole)
    : false;
  const assignees = detail?.assignees ?? row?.assignees ?? [];
  const solvingType = detail?.solvingType ?? row?.solvingType;
  const next = nextTicketStatus(status);
  const [showFeedback, setShowFeedback] = useState(false);
  const [queueDraft, setQueueDraft] = useState("");
  const dismissedFeedbackFor = useRef<string | null>(null);
  const forcedFeedbackFor = useRef<string | null>(null);
  const awaitingFeedback = status === "RESOLVED";
  const lastIncomingId = (detail?.messages ?? [])
    .filter((message) => message.senderId !== actorUserId)
    .at(-1)?.id;

  const queueNumber = detail?.queueNumber ?? row?.queueNumber;
  const ticketsAhead = detail?.ticketsAhead ?? row?.ticketsAhead;
  const priority = detail?.priority ?? row?.priority ?? "MEDIUM";
  const queued = isDiQueueStatus(status);

  useEffect(() => {
    setQueueDraft(queueNumber != null ? String(queueNumber) : "");
  }, [queueNumber, row?.id]);

  const markAsRead = markRead.mutate;

  useEffect(() => {
    if (!row) return;
    markAsRead({ id: row.id, actorUserId, actorRole });
  }, [row?.id, actorUserId, actorRole, lastIncomingId, markAsRead, row]);

  useEffect(() => {
    if (!detail || !isOpener) return;
    if (detail.status !== "RESOLVED") {
      dismissedFeedbackFor.current = null;
      setShowFeedback(false);
      return;
    }
    const forceKey = forceFeedback ? `${detail.id}:${feedbackNonce ?? "open"}` : null;
    if (forceKey && forcedFeedbackFor.current !== forceKey) {
      forcedFeedbackFor.current = forceKey;
      dismissedFeedbackFor.current = null;
      setShowFeedback(true);
      return;
    }
    if (dismissedFeedbackFor.current !== detail.id) {
      setShowFeedback(true);
    }
  }, [detail?.id, detail?.status, isOpener, forceFeedback, feedbackNonce]);

  if (!row) return null;

  return (
    <>
      <ViewDrawerChrome
        open={open}
        onClose={onClose}
        panelClassName="max-w-xl overflow-hidden border-border bg-background"
        backdropClassName="bg-navy/30 backdrop-blur-sm dark:bg-black/55"
      >
        <div className="flex items-start justify-between gap-3 border-b px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="font-mono text-xs text-slate-500">{row.ticketNo}</p>
            <h2 className="mt-1 font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {detail?.title ?? row.title}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusPill status={TICKET_STATUS_LABELS[status]} />
              <QueueBadge queueNumber={queueNumber} />
              {isDi && <StatusPill status={TICKET_PRIORITY_LABELS[priority]} />}
              {solvingType && <StatusPill status={TICKET_SOLVING_LABELS[solvingType]} />}
              <span className="font-sans text-xs text-slate-500">
                {TICKET_CATEGORY_LABELS[detail?.category ?? row.category]}
              </span>
              <span className="font-sans text-xs text-slate-500">
                {raiserDepartment(detail ?? row)}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-muted"
            aria-label="Close ticket"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="min-h-0 shrink-0 space-y-3 overflow-y-auto p-4 sm:max-h-[38%] sm:p-5">
          <TicketProgress status={status} />

          {formatQueuePosition({
            queueNumber: queueNumber ?? null,
            ticketsAhead: ticketsAhead ?? null,
          }) && (
            <motion.div
              key={queueNumber ?? "none"}
              initial={{ opacity: 0.6, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-2xl border border-gold/30 bg-gold/10 p-4 dark:border-gold/40 dark:bg-gold/10"
            >
              <p className="font-sans text-sm font-semibold text-navy dark:text-gold">
                {isDi
                  ? `Queue #${queueNumber}`
                  : formatQueuePosition({
                      queueNumber: queueNumber ?? null,
                      ticketsAhead: ticketsAhead ?? null,
                    })}
              </p>
              {!isDi && ticketsAhead === 0 && (
                <p className="mt-1 font-sans text-xs text-slate-600 dark:text-slate-300">
                  You are next — please be ready.
                </p>
              )}
            </motion.div>
          )}

          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-border dark:bg-card/90">
            <p className="whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-300">
              {detail?.description ?? row.description}
            </p>
            <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Opened by</dt>
                <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">
                  {formatStaffCardName(detail?.createdBy ?? row.createdBy)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Created</dt>
                <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">
                  {formatTicketDate(detail?.createdAt ?? row.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Assigned</dt>
                <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">
                  {formatAssignees(assignees)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Solving type</dt>
                <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">
                  {solvingType ? TICKET_SOLVING_LABELS[solvingType] : "Not set"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Closed</dt>
                <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">
                  {formatTicketDate(detail?.closedAt ?? row.closedAt)}
                </dd>
              </div>
            </dl>
            {(detail?.attachmentUrl || row.attachmentFileName) && (
              <button
                type="button"
                disabled={!detail?.attachmentUrl}
                onClick={() => {
                  if (detail?.attachmentUrl && detail.attachmentFileName) {
                    downloadFromUrl(detail.attachmentUrl, detail.attachmentFileName);
                  }
                }}
                className="btn-outline mt-4 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium disabled:opacity-50 cursor-pointer"
              >
                <Paperclip className="size-3.5" />
                {detail?.attachmentFileName ?? row.attachmentFileName}
                <Download className="size-3.5" />
              </button>
            )}
          </div>

          {isDi && (
            <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-border dark:bg-card/90">
              <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">Priority</p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {TICKET_PRIORITIES.map((option) => (
                  <WriteButton
                    key={option}
                    type="button"
                    pending={updatePriority.isPending}
                    disabled={status === "CLOSED"}
                    onClick={() =>
                      updatePriority.mutate({
                        id: row.id,
                        priority: option,
                        actorUserId,
                        actorRole,
                      })
                    }
                    className={`h-9 w-full rounded-lg border text-xs font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 ${
                      priority === option
                        ? "border-gold bg-navy text-navy-foreground"
                        : "border-slate-200/80 bg-white/80 text-slate-700 dark:border-border dark:bg-card dark:text-slate-300"
                    }`}
                  >
                    {TICKET_PRIORITY_LABELS[option]}
                  </WriteButton>
                ))}
              </div>
            </div>
          )}

          {isDi && queued && (
            <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-border dark:bg-card/90">
              <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">Queue number</p>
              <p className="mt-1 font-sans text-xs text-slate-500">
                Other tickets shift automatically when you change this number.
              </p>
              <form
                className="mt-3 flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void queueGuard.run(() => {
                    const next = Number(queueDraft);
                    if (!Number.isInteger(next) || next < 1) return;
                    updateQueue.mutate({
                      id: row.id,
                      queueNumber: next,
                      actorUserId,
                      actorRole,
                    });
                  });
                }}
              >
                <input
                  type="number"
                  min={1}
                  value={queueDraft}
                  onChange={(event) => setQueueDraft(event.target.value)}
                  className="h-9 w-24 rounded-lg border border-input bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                  aria-label="Queue number"
                />
                <WriteButton
                  type="button"
                  guard={queueGuard}
                  pending={queueGuard.pending}
                  disabled={queueDraft === String(queueNumber)}
                  onClick={() => {
                    const next = Number(queueDraft);
                    if (!Number.isInteger(next) || next < 1) return;
                    updateQueue.mutate({
                      id: row.id,
                      queueNumber: next,
                      actorUserId,
                      actorRole,
                    });
                  }}
                  className="btn-primary h-9 rounded-lg px-4 text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  {updateQueue.isPending ? "Updating…" : "Update"}
                </WriteButton>
              </form>
            </div>
          )}

          {isDi && (
            <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-border dark:bg-card/90">
              <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">Solving type</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {TICKET_SOLVING_TYPES.map((option) => (
                  <WriteButton
                    key={option}
                    type="button"
                    pending={updateSolving.isPending}
                    disabled={status === "CLOSED"}
                    onClick={() =>
                      updateSolving.mutate({
                        id: row.id,
                        solvingType: option,
                        actorUserId,
                        actorRole,
                      })
                    }
                    className={`h-9 w-full rounded-lg border text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 ${
                      solvingType === option
                        ? "border-gold bg-navy text-navy-foreground"
                        : "border-slate-200/80 bg-white/80 text-slate-700 dark:border-border dark:bg-card dark:text-slate-300"
                    }`}
                  >
                    {TICKET_SOLVING_LABELS[option]}
                  </WriteButton>
                ))}
              </div>
            </div>
          )}

          {isDi && (
            <TicketAssignPanel
              ticketId={row.id}
              actorUserId={actorUserId}
              actorRole={actorRole}
              disabled={status === "CLOSED"}
            />
          )}

          {isDi && awaitingFeedback && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-sm dark:border-amber-800 dark:bg-amber-950/40">
              <p className="font-medium text-amber-800 dark:text-amber-300">Waiting for opener feedback</p>
              <p className="mt-1 text-amber-700 dark:text-amber-200">
                This ticket stays Resolved until the opener confirms whether the issue is fixed.
              </p>
            </div>
          )}

          {isOpener && awaitingFeedback && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-800 dark:bg-amber-950/40">
              <p className="font-sans text-sm text-amber-800 dark:text-amber-200">
                DI marked this ticket Resolved. Please confirm whether the issue is fixed.
              </p>
              <button
                type="button"
                onClick={() => setShowFeedback(true)}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                Give feedback
              </button>
            </div>
          )}

          {isDi && next && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-border dark:bg-card/90">
              <p className="font-sans text-sm text-slate-600 dark:text-slate-300">
                Next status: <span className="font-semibold">{TICKET_STATUS_LABELS[next]}</span>
              </p>
              <WriteButton
                type="button"
                pending={updateStatus.isPending}
                onClick={() =>
                  updateStatus.mutate({
                    id: row.id,
                    status: next,
                    actorUserId,
                    actorRole,
                  })
                }
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {updateStatus.isPending ? "Updating…" : `Move to ${TICKET_STATUS_LABELS[next]}`}
              </WriteButton>
            </div>
          )}

          {detail?.feedback && !awaitingFeedback && (
            <div
              className={cn(
                "rounded-2xl border p-4 text-sm",
                detail.feedback.issueFixed
                  ? "border-emerald-200 bg-emerald-50/80 dark:border-emerald-800 dark:bg-emerald-950/40"
                  : "border-rose-200 bg-rose-50/80 dark:border-rose-800 dark:bg-rose-950/40",
              )}
            >
              <p
                className={cn(
                  "font-medium",
                  detail.feedback.issueFixed
                    ? "text-emerald-800 dark:text-emerald-300"
                    : "text-rose-800 dark:text-rose-300",
                )}
              >
                {detail.feedback.issueFixed ? "Feedback received" : "Previous feedback"}
              </p>
              <p
                className={cn(
                  "mt-1",
                  detail.feedback.issueFixed
                    ? "text-emerald-700 dark:text-emerald-200"
                    : "text-rose-700 dark:text-rose-200",
                )}
              >
                Issue fixed: {detail.feedback.issueFixed ? "Yes" : "No"} · Rating {detail.feedback.rating}/5
              </p>
              {detail.feedback.comment && (
                <p
                  className={cn(
                    "mt-1",
                    detail.feedback.issueFixed
                      ? "text-emerald-700 dark:text-emerald-200"
                      : "text-rose-700 dark:text-rose-200",
                  )}
                >
                  {detail.feedback.comment}
                </p>
              )}
            </div>
          )}

          {detailQuery.isError && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
              Could not load ticket details.
            </p>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col px-4 pb-4 sm:px-5">
          {canChat ? (
            <TicketChat
              ticketId={row.id}
              messages={detail?.messages ?? []}
              actorUserId={actorUserId}
              actorRole={actorRole}
              counterpartLastReadAt={detail?.counterpartLastReadAt}
              disabled={status === "CLOSED"}
              loading={detailQuery.isLoading && !detail}
            />
          ) : (
            <div className="flex min-h-[180px] flex-1 items-center justify-center rounded-2xl border border-slate-200/80 bg-white/70 p-6 text-center text-sm text-slate-500 dark:border-border dark:bg-card/80">
              Chat is limited to the ticket opener, assigned DI staff, and DI.
            </div>
          )}
        </div>
      </ViewDrawerChrome>

      {showFeedback && open && detail && isOpener && awaitingFeedback && (
        <FeedbackDialog
          key="ticket-feedback"
          ticket={detail}
          actorUserId={actorUserId}
          actorRole={actorRole}
          onClose={() => {
            dismissedFeedbackFor.current = detail.id;
            setShowFeedback(false);
          }}
        />
      )}
    </>
  );
}
