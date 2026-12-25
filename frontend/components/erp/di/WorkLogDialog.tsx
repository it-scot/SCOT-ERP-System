"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { useCreateWorkLog, useUpdateWorkLog } from "@/hooks/use-work-logs";
import { useTickets } from "@/hooks/use-tickets";
import { isoDate, splitMinutes, WORK_LOG_TYPE_LABELS, WORK_LOG_TYPES, type WorkLog } from "@/lib/work-logs";
import { DatePicker } from "@/components/ui/date-picker";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

export function WorkLogDialog({
  open,
  actorUserId,
  log,
  onClose,
}: {
  open: boolean;
  actorUserId: string;
  log: WorkLog | null;
  onClose: () => void;
}) {
  const createLog = useCreateWorkLog(actorUserId);
  const updateLog = useUpdateWorkLog(actorUserId);
  const ticketsQuery = useTickets({
    actorUserId,
    actorRole: "DI",
    sort: "createdAt",
  });
  const [date, setDate] = useState(isoDate(new Date()));
  const [workType, setWorkType] = useState<(typeof WORK_LOG_TYPES)[number]>("MAINTENANCE");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [hours, setHours] = useState("1");
  const [minutes, setMinutes] = useState("0");
  const [ticketId, setTicketId] = useState("");

  useEffect(() => {
    if (!open) return;
    if (log) {
      const split = splitMinutes(log.minutesSpent);
      setDate(log.date.slice(0, 10));
      setWorkType(log.workType);
      setTitle(log.title);
      setDescription(log.description);
      setHours(String(split.hours));
      setMinutes(String(split.minutes));
      setTicketId(log.ticketId ?? "");
      return;
    }
    setDate(isoDate(new Date()));
    setWorkType("MAINTENANCE");
    setTitle("");
    setDescription("");
    setHours("1");
    setMinutes("0");
    setTicketId("");
  }, [log, open]);

  const pending = createLog.isPending || updateLog.isPending;

  const submit = async () => {
    if (!title.trim()) {
      toast.error("Please add a title");
      return;
    }
    if (!description.trim()) {
      toast.error("Please add a description");
      return;
    }
    const payload = {
      date,
      workType,
      title: title.trim(),
      description: description.trim(),
      hours: Number(hours) || 0,
      minutes: Number(minutes) || 0,
      ticketId: ticketId || undefined,
      actorUserId,
      actorRole: "DI" as const,
    };
    try {
      if (log) await updateLog.mutateAsync({ id: log.id, ...payload });
      else await createLog.mutateAsync(payload);
      onClose();
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => {
            if (!pending) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-labelledby="work-log-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
          >
            <MobileSheetHandle />
            <div className="flex shrink-0 items-start justify-between border-b px-5 py-4">
              <div>
                <p className="font-sans text-xs font-medium tracking-wider text-steel uppercase dark:text-primary">
                  Digital Infrastructure
                </p>
                <h2
                  id="work-log-title"
                  className="mt-1 font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  {log ? "Edit work log" : "Add work log"}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="grid size-8 place-items-center rounded-md hover:bg-muted"
                aria-label="Close work log"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Date</span>
                <DatePicker value={date} onChange={setDate} className={field} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Work type</span>
                <select
                  value={workType}
                  onChange={(event) => setWorkType(event.target.value as typeof workType)}
                  className={field}
                >
                  {WORK_LOG_TYPES.map((option) => (
                    <option key={option} value={option}>
                      {WORK_LOG_TYPE_LABELS[option]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Title</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className={field}
                  maxLength={160}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Description</span>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">Hours</span>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={hours}
                    onChange={(event) => setHours(event.target.value)}
                    className={field}
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">Minutes</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={minutes}
                    onChange={(event) => setMinutes(event.target.value)}
                    className={field}
                  />
                </label>
              </div>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Related ticket (optional)</span>
                <select value={ticketId} onChange={(event) => setTicketId(event.target.value)} className={field}>
                  <option value="">None</option>
                  {(ticketsQuery.data ?? []).map((ticket) => (
                    <option key={ticket.id} value={ticket.id}>
                      {ticket.ticketNo} · {ticket.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex flex-col gap-2 border-t border-slate-200/80 bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-700 sm:flex-row sm:justify-end sm:gap-2 sm:px-5 sm:pb-3 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
              <button
                type="button"
                onClick={onClose}
                className="btn-outline h-9 rounded-lg px-4 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={pending}
                onClick={() => submit()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {pending ? "Saving…" : "Save log"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
