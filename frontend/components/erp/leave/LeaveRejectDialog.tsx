"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useState } from "react";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  formatLeaveDateRange,
  LEAVE_TYPE_LABELS,
  type LeaveRequest,
} from "@/lib/leave";

export function LeaveRejectDialog({
  request,
  pending,
  onClose,
  onConfirm,
}: {
  request: LeaveRequest | null;
  pending?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const trimmed = reason.trim();
  const ready = trimmed.length >= 3;

  return (
    <AnimatePresence>
      {request && (
        <motion.div
          className="fixed inset-0 z-[90] grid place-items-center bg-navy/40 p-4 backdrop-blur-sm dark:bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-labelledby="reject-leave-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.95, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="reject-leave-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  Decline leave
                </h2>
                <p className="mt-1 font-sans text-xs text-slate-500">
                  {request.user?.fullName ?? "Staff"} · {LEAVE_TYPE_LABELS[request.type]} ·{" "}
                  {formatLeaveDateRange(request.startDate, request.endDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="grid size-8 place-items-center rounded-lg hover:bg-muted"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
            <label className="mt-4 block">
              <span className="font-sans text-xs font-medium text-slate-600 dark:text-slate-300">
                Reason
              </span>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={4}
                placeholder="Explain why this request cannot be approved"
                className="mt-1 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="btn-outline h-9 rounded-lg px-4 text-sm cursor-pointer"
              >
                Keep pending
              </button>
              <WriteButton
                type="button"
                pending={pending}
                disabled={!ready}
                onClick={() => onConfirm(trimmed)}
                className="h-9 rounded-lg bg-rose-600 px-4 text-sm font-medium text-white transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
              >
                {pending ? "Declining…" : "Confirm decline"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
