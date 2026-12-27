"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { X } from "lucide-react";
import { useEffect } from "react";
import { ApplyLeaveForm } from "@/components/erp/leave/ApplyLeaveForm";
import type { LeaveShiftHours, LeaveType } from "@/lib/leave";
import type { Gender, MaritalStatus, WorkSchedule } from "@/lib/users";

export function ApplyLeaveDialog({
  open,
  userId,
  gender,
  maritalStatus,
  schedules,
  shift,
  initialType,
  initialAnnualQuarter,
  initialAnnualYear,
  onClose,
}: {
  open: boolean;
  userId: string;
  gender?: Gender | null;
  maritalStatus?: MaritalStatus | null;
  schedules?: WorkSchedule[];
  shift?: LeaveShiftHours | null;
  initialType?: LeaveType;
  initialAnnualQuarter?: number | null;
  initialAnnualYear?: number | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="apply-leave-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
          >
            <MobileSheetHandle />
            <div className="flex shrink-0 items-center justify-between border-b bg-card/95 px-5 py-4 backdrop-blur-md sm:px-6">
              <div>
                <h2
                  id="apply-leave-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  Apply leave
                </h2>
                <p className="font-sans text-xs text-slate-500">Balances update after supervisor approval.</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="grid size-8 place-items-center rounded-md hover:bg-muted"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              <ApplyLeaveForm
                key={`${userId}-${initialType ?? "default"}-${initialAnnualYear ?? "cur"}-${initialAnnualQuarter ?? "none"}`}
                userId={userId}
                gender={gender}
                maritalStatus={maritalStatus}
                schedules={schedules}
                shift={shift}
                initialType={initialType}
                initialAnnualQuarter={initialAnnualQuarter}
                initialAnnualYear={initialAnnualYear}
                onSuccess={onClose}
              />
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
