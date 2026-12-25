"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useState } from "react";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  formatLeaveDateRange,
  formatLeaveStaffName,
  LEAVE_TYPE_LABELS,
  type LeaveRequest,
} from "@/lib/leave";
import { modalSheetFooterClass } from "@/lib/modal-sheet";
import { cn } from "@/lib/utils";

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
    <ModalPortal>
      <AnimatePresence>
        {request && (
          <motion.div
            className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-labelledby="reject-leave-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
          >
            <MobileSheetHandle />
            <div className="flex items-start justify-between gap-3 px-4 pt-1 pr-12 sm:px-5">
              <div className="min-w-0">
                <h2
                  id="reject-leave-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  Decline leave
                </h2>
                <p className="mt-1 break-words font-sans text-xs text-slate-500 [overflow-wrap:anywhere]">
                  {formatLeaveStaffName(request.user)} · {LEAVE_TYPE_LABELS[request.type]} ·{" "}
                  {formatLeaveDateRange(request.startDate, request.endDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="absolute right-3 top-3 grid size-8 place-items-center rounded-lg hover:bg-muted sm:right-4 sm:top-4"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
            <label className="mt-4 block px-4 sm:px-5">
              <span className="font-sans text-xs font-medium text-slate-600 dark:text-slate-300">
                Reason
              </span>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={4}
                placeholder="Explain why this request cannot be approved"
                className="mt-1 min-h-[6.5rem] w-full rounded-xl border border-input bg-card px-3 py-2.5 text-base text-foreground outline-none focus:ring-2 focus:ring-ring sm:min-h-0 sm:text-sm"
              />
            </label>
            <div className={cn(modalSheetFooterClass, "mt-4")}>
              <button
                type="button"
                onClick={onClose}
                className="btn-outline px-4 text-sm cursor-pointer"
              >
                Keep pending
              </button>
              <WriteButton
                type="button"
                pending={pending}
                disabled={!ready}
                onClick={() => onConfirm(trimmed)}
                className="bg-rose-600 px-4 text-sm font-medium text-white transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
              >
                {pending ? "Declining…" : "Confirm decline"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
