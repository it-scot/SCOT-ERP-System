"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { Star, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { useSubmitTicketFeedback } from "@/hooks/use-tickets";
import type { TicketDetail } from "@/lib/tickets";
import type { Role } from "@/lib/users";
import { cn } from "@/lib/utils";

const FACES: Record<number, { emoji: string; label: string }> = {
  0: { emoji: "🙂", label: "How was support?" },
  1: { emoji: "😢", label: "Sad" },
  2: { emoji: "🙁", label: "A bit unhappy" },
  3: { emoji: "😐", label: "Neutral" },
  4: { emoji: "🙂", label: "Happy" },
  5: { emoji: "😄", label: "Very happy" },
};

export function FeedbackDialog({
  ticket,
  actorUserId,
  actorRole,
  onClose,
}: {
  ticket: TicketDetail;
  actorUserId: string;
  actorRole: Role;
  onClose: () => void;
}) {
  const submitFeedback = useSubmitTicketFeedback(actorUserId);
  const [issueFixed, setIssueFixed] = useState<boolean | null>(null);
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const shown = hoverRating || rating;
  const face = FACES[shown] ?? FACES[0];

  const submit = async () => {
    if (issueFixed === null) {
      toast.error("Please say whether the issue was fixed");
      return;
    }
    if (rating < 1) {
      toast.error("Please rate support quality");
      return;
    }
    try {
      await submitFeedback.mutateAsync({
        id: ticket.id,
        issueFixed,
        rating,
        comment: comment.trim() || undefined,
        submittedById: actorUserId,
        actorRole,
      });
      onClose();
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <ModalPortal>
      <motion.div
        className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-labelledby="ticket-feedback-title"
        onClick={(event) => event.stopPropagation()}
        initial={{ scale: 0.98, y: 28, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.98, y: 16, opacity: 0 }}
        transition={{ type: "spring", stiffness: 360, damping: 30 }}
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
      >
        <MobileSheetHandle />
        <div className="flex shrink-0 items-start justify-between border-b px-6 py-4">
          <div>
            <p className="font-sans text-xs font-medium tracking-wider text-steel uppercase dark:text-primary">
              {ticket.ticketNo}
            </p>
            <h2
              id="ticket-feedback-title"
              className="mt-1 font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
            >
              Was the issue fixed?
            </h2>
            <p className="mt-1 font-sans text-xs text-slate-500">
              {ticket.title}. Yes closes the ticket. No sends it back to DI.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-md hover:bg-muted"
            aria-label="Close feedback"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="space-y-5 p-6">
          <div>
            <p className="mb-2 text-xs font-medium">
              Was the issue fixed? <span className="text-rose-600">*</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: true, label: "Yes" },
                { value: false, label: "No" },
              ].map((option) => (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => setIssueFixed(option.value)}
                  className={cn(
                    "h-10 rounded-lg border text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98]",
                    issueFixed === option.value
                      ? option.value
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200"
                        : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                      : "border-slate-200/80 bg-white/80 hover:bg-muted dark:border-border dark:bg-card",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-navy/[0.03] px-4 py-5 text-center dark:border-border dark:bg-gold/5">
            <div className="mx-auto grid size-20 place-items-center rounded-full bg-white shadow-sm ring-1 ring-gold/40 dark:bg-card">
              <AnimatePresence mode="wait">
                <motion.span
                  key={face.emoji + shown}
                  initial={{ scale: 0.45, rotate: -18, opacity: 0 }}
                  animate={{ scale: 1, rotate: 0, opacity: 1 }}
                  exit={{ scale: 0.45, rotate: 18, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 420, damping: 22 }}
                  className="text-5xl leading-none"
                  aria-hidden
                >
                  {face.emoji}
                </motion.span>
              </AnimatePresence>
            </div>
            <p className="mt-3 font-sans text-sm font-medium text-slate-800 dark:text-slate-100">
              {face.label}
            </p>
            <p className="mb-3 font-sans text-xs text-slate-500">Support quality</p>
            <div
              className="flex items-center justify-center gap-1"
              onMouseLeave={() => setHoverRating(0)}
            >
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRating(value)}
                  onMouseEnter={() => setHoverRating(value)}
                  onFocus={() => setHoverRating(value)}
                  onBlur={() => setHoverRating(0)}
                  className="rounded-md p-1 hover:scale-[1.08] active:scale-[0.96]"
                  aria-label={`${value} star${value === 1 ? "" : "s"}`}
                  aria-pressed={value <= rating}
                >
                  <Star
                    className={cn(
                      "size-7 transition-colors",
                      value <= shown ? "fill-gold text-gold" : "text-slate-300 dark:text-slate-600",
                    )}
                  />
                </button>
              ))}
            </div>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium">Comment (optional)</span>
            <textarea
              rows={3}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Anything DI should know?"
              className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
        </div>
        <div className="flex flex-col gap-2 border-t border-slate-200/80 bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-700 sm:flex-row sm:justify-end sm:gap-2 sm:px-5 sm:pb-3 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
          <button type="button" onClick={onClose} className="btn-outline h-9 rounded-lg px-4 text-sm cursor-pointer">
            Later
          </button>
          <WriteButton
            type="button"
            pending={submitFeedback.isPending}
            onClick={() => submit()}
            className="btn-primary h-9 rounded-lg px-4 text-sm font-medium disabled:opacity-60 cursor-pointer"
          >
            {submitFeedback.isPending ? "Sending…" : "Submit feedback"}
          </WriteButton>
        </div>
      </motion.div>
      </motion.div>
    </ModalPortal>
  );
}
