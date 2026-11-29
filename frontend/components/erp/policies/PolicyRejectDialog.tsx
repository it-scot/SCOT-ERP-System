"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useState } from "react";
import { WriteButton } from "@/components/erp/WriteButton";
import type { PolicyDocument } from "@/lib/policies";

export function PolicyRejectDialog({
  policy,
  pending,
  onClose,
  onConfirm,
}: {
  policy: PolicyDocument | null;
  pending?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const trimmed = reason.trim();
  const ready = trimmed.length >= 3;

  return (
    <AnimatePresence>
      {policy && (
        <motion.div
          className="fixed inset-0 z-[90] grid place-items-center bg-navy/40 p-4 backdrop-blur-sm dark:bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-labelledby="reject-policy-title"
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
                  id="reject-policy-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  Reject policy
                </h2>
                <p className="mt-1 font-sans text-xs text-slate-500">
                  {policy.title} · {policy.type.name} · v{policy.version}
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
                placeholder="Explain why this policy cannot be approved"
                className="mt-1 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={onClose} className="btn-ghost px-3 py-2 text-sm">
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={pending}
                disabled={!ready}
                onClick={() => onConfirm(trimmed)}
                className="btn-primary rounded-xl px-4 py-2 text-sm disabled:opacity-60"
              >
                {pending ? "Rejecting…" : "Reject"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
