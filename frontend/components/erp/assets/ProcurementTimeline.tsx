"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  BadgeCheck,
  FilePenLine,
  FileText,
  Landmark,
  Package,
  Send,
  ShoppingCart,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { formatStaffCardName } from "@/lib/users";
import {
  formatAssetDateTime,
  formatMoney,
  procurementTimelinePhase,
  procurementTimelineProgress,
  procurementTimelineSteps,
  type ProcurementRequest,
  type ProcurementStatus,
} from "@/lib/assets";
import { cn } from "@/lib/utils";

const PROCUREMENT_STEP_ICONS: Record<string, LucideIcon> = {
  PENDING: FilePenLine,
  QUOTATIONS_ADDED: FileText,
  SENT_TO_DI: Send,
  PENDING_COO: Send,
  VERIFIED_BY_DI: BadgeCheck,
  APPROVED_BY_COO: Landmark,
  PURCHASED: ShoppingCart,
  HANDED_OVER: Package,
};

function StepCircle({
  Icon,
  complete,
  current,
  rejectedHere,
  future,
  scale,
}: {
  Icon: LucideIcon;
  complete: boolean;
  current: boolean;
  rejectedHere: boolean;
  future: boolean;
  scale: number;
}) {
  return (
    <span className="relative z-10 inline-flex rounded-full bg-slate-50 p-1 dark:bg-slate-900">
      <motion.span
        initial={false}
        animate={{ scale }}
        transition={{ type: "spring", stiffness: 420, damping: 24 }}
        className={cn(
          "grid size-10 place-items-center rounded-full border-2 shadow-sm",
          complete &&
            "border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950 dark:text-emerald-300",
          current &&
            "border-amber-400 bg-amber-50 text-amber-800 ring-4 ring-amber-200/60 dark:border-amber-500 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-900/50",
          rejectedHere &&
            "border-rose-400 bg-rose-50 text-rose-700 ring-4 ring-rose-200/50 dark:border-rose-500 dark:bg-rose-950 dark:text-rose-300 dark:ring-rose-900/40",
          future &&
            "border-slate-200 bg-white text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-500",
        )}
        aria-current={current ? "step" : undefined}
      >
        <Icon className="size-4" aria-hidden />
      </motion.span>
    </span>
  );
}

function StageDetails({
  stepKey,
  request,
}: {
  stepKey: string;
  request: ProcurementRequest;
}) {
  const selected = request.quotations.find((quote) => quote.isSelected);
  const isNonIt = request.category === "NON_IT";

  if (stepKey === "PENDING") {
    return (
      <div className="space-y-1 font-sans text-xs text-slate-600 dark:text-slate-300">
        <p>
          Requested by <span className="font-medium">{formatStaffCardName(request.requestedBy)}</span>
        </p>
        <p>Created {formatAssetDateTime(request.createdAt)}</p>
        <p>Qty {request.quantity}</p>
        {request.linkedTicket && (
          <p>
            Linked ticket {request.linkedTicket.ticketNo} · {request.linkedTicket.title}
          </p>
        )}
      </div>
    );
  }

  if (
    stepKey === "QUOTATIONS_ADDED" ||
    stepKey === "SENT_TO_DI" ||
    stepKey === "PENDING_COO"
  ) {
    if (request.quotations.length === 0) {
      return (
        <p className="font-sans text-xs text-slate-500">No quotations on this request yet.</p>
      );
    }
    return (
      <div className="grid gap-2">
        {request.quotations.map((quote) => (
          <div
            key={quote.id}
            className={cn(
              "rounded-lg border px-3 py-2 font-sans text-xs",
              quote.isSelected
                ? "border-gold bg-amber-50/70 dark:border-gold dark:bg-amber-950/30"
                : "border-slate-200 dark:border-border",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-800 dark:text-slate-100">
                {quote.supplierName}
              </span>
              <span>{formatMoney(quote.amount)}</span>
            </div>
            {quote.notes && <p className="mt-1 text-slate-500">{quote.notes}</p>}
            {quote.fileUrl && (
              <a
                href={quote.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-steel hover:underline dark:text-primary"
              >
                <FileText className="size-3" />
                {quote.fileName ?? "View PDF"}
              </a>
            )}
            {quote.isSelected && (
              <p className="mt-1 text-amber-700 dark:text-amber-300">Selected</p>
            )}
          </div>
        ))}
        {stepKey === "SENT_TO_DI" && request.sentToDiAt && (
          <p className="text-slate-500">Sent {formatAssetDateTime(request.sentToDiAt)}</p>
        )}
        {stepKey === "PENDING_COO" && isNonIt && request.verifiedAt && (
          <p className="text-slate-500">
            Sent to COO {formatAssetDateTime(request.verifiedAt)}
            {request.verifiedBy ? ` by ${formatStaffCardName(request.verifiedBy)}` : ""}
          </p>
        )}
      </div>
    );
  }

  if (stepKey === "VERIFIED_BY_DI") {
    if (!request.verifiedAt && !request.verifiedBy) {
      return (
        <p className="font-sans text-xs text-slate-500">DI has not verified a quotation yet.</p>
      );
    }
    return (
      <div className="space-y-1 font-sans text-xs text-slate-600 dark:text-slate-300">
        <p>
          Verified by{" "}
          <span className="font-medium">
            {request.verifiedBy ? formatStaffCardName(request.verifiedBy) : "DI"}
          </span>
        </p>
        {request.verifiedAt && <p>{formatAssetDateTime(request.verifiedAt)}</p>}
        {selected && (
          <p>
            Selected: {selected.supplierName} · {formatMoney(selected.amount)}
          </p>
        )}
      </div>
    );
  }

  if (stepKey === "APPROVED_BY_COO") {
    if (request.status === "PENDING_COO") {
      return (
        <p className="font-sans text-xs text-amber-700 dark:text-amber-300">
          Awaiting COO approval.
        </p>
      );
    }
    if (request.cooApprovedAt || request.cooApprovedBy) {
      return (
        <div className="space-y-1 font-sans text-xs text-slate-600 dark:text-slate-300">
          <p>
            Approved by{" "}
            <span className="font-medium">
              {request.cooApprovedBy ? formatStaffCardName(request.cooApprovedBy) : "COO"}
            </span>
          </p>
          {request.cooApprovedAt && <p>{formatAssetDateTime(request.cooApprovedAt)}</p>}
        </div>
      );
    }
    if (
      request.rejectionReason &&
      (request.status === "QUOTATIONS_ADDED" || request.status === "REJECTED")
    ) {
      return (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-sans text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
          Rejected: {request.rejectionReason}
        </p>
      );
    }
    return (
      <p className="font-sans text-xs text-slate-500">No COO decision recorded yet.</p>
    );
  }

  if (stepKey === "PURCHASED") {
    if (!request.purchasedAt && request.status !== "PURCHASED" && request.status !== "HANDED_OVER") {
      return (
        <p className="font-sans text-xs text-slate-500">Not purchased yet.</p>
      );
    }
    return (
      <div className="space-y-1 font-sans text-xs text-slate-600 dark:text-slate-300">
        {request.purchasedAt && <p>Purchased {formatAssetDateTime(request.purchasedAt)}</p>}
        {isNonIt && <p>In Admin stock (no handover).</p>}
        {selected && (
          <p>
            Supplier {selected.supplierName} · {formatMoney(selected.amount)}
          </p>
        )}
      </div>
    );
  }

  if (stepKey === "HANDED_OVER") {
    if (!request.handedOverAt && request.status !== "HANDED_OVER") {
      return (
        <p className="font-sans text-xs text-slate-500">Not handed over yet.</p>
      );
    }
    return (
      <p className="font-sans text-xs text-slate-600 dark:text-slate-300">
        Handed over {request.handedOverAt ? formatAssetDateTime(request.handedOverAt) : ""}
      </p>
    );
  }

  return null;
}

export function ProcurementTimeline({
  status,
  rejectionReason,
  request,
}: {
  status: ProcurementStatus;
  rejectionReason?: string | null;
  /** When provided, steps are expandable with stage history. */
  request?: ProcurementRequest;
}) {
  const category = request?.category ?? "IT";
  const steps = procurementTimelineSteps(category);
  const { completedThrough, inProgress } = procurementTimelinePhase(status, category);
  const rejected = status === "REJECTED";
  const progress = procurementTimelineProgress(status, category);
  const lastIndex = steps.length - 1;
  /** Reject highlight sits on Sent to DI (IT) / Sent to COO (Non-IT). */
  const rejectStepIndex = 2;
  const [expanded, setExpanded] = useState<string | null>(null);
  const colClass =
    category === "NON_IT" ? "grid-cols-5" : "grid-cols-7";
  const trackInset = category === "NON_IT" ? "10%" : "7.14%";
  const trackWidth = category === "NON_IT" ? "80%" : "85.72%";

  const toggle = (key: string) => {
    if (!request) return;
    setExpanded((current) => (current === key ? null : key));
  };

  const stepState = (index: number) => {
    // Green = every step up to and including the last completed milestone.
    const complete = !rejected && index <= completedThrough;
    // Amber = only the waiting / in-progress step (never a completed milestone).
    const current = !rejected && inProgress != null && index === inProgress;
    const rejectedHere = rejected && index === rejectStepIndex;
    const future = !complete && !current && !rejectedHere;
    return { complete, current, rejectedHere, future };
  };

  return (
    <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50 p-4 dark:border-border dark:bg-slate-900">
      <p className="mb-4 font-sans text-[11px] font-medium uppercase tracking-wide text-slate-500">
        Status timeline
        {request ? (
          <span className="ml-2 font-normal normal-case tracking-normal text-slate-400">
            · click a step for details
          </span>
        ) : null}
      </p>

      <div className="hidden sm:block">
        <div className="relative px-1 pt-1">
          <div
            className="pointer-events-none absolute top-5 z-0 h-1.5 -translate-y-1/2 rounded-full bg-slate-200 dark:bg-slate-700"
            style={{ left: trackInset, right: trackInset }}
          />
          <motion.div
            className={cn(
              "pointer-events-none absolute top-5 z-0 h-1.5 -translate-y-1/2 origin-left rounded-full",
              rejected ? "bg-rose-400 dark:bg-rose-500" : "bg-emerald-500 dark:bg-emerald-400",
            )}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: progress }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            style={{ left: trackInset, width: trackWidth }}
          />
          <ol className={cn("relative z-10 grid gap-0.5", colClass)}>
            {steps.map((step, index) => {
              const { complete, current, rejectedHere, future } = stepState(index);
              const isOpen = expanded === step.key;
              const Icon = rejectedHere
                ? X
                : (PROCUREMENT_STEP_ICONS[step.key] ?? FilePenLine);

              return (
                <li key={step.key} className="flex flex-col items-center text-center">
                  <button
                    type="button"
                    disabled={!request}
                    onClick={() => toggle(step.key)}
                    className={cn(
                      "flex flex-col items-center rounded-lg px-0.5 py-0.5",
                      request && "cursor-pointer hover:opacity-90",
                      !request && "cursor-default",
                      isOpen && "bg-white/70 dark:bg-slate-800/60",
                    )}
                  >
                    <StepCircle
                      Icon={Icon}
                      complete={complete}
                      current={current}
                      rejectedHere={rejectedHere}
                      future={future}
                      scale={current || rejectedHere || isOpen ? 1.08 : 1}
                    />
                    <span
                      className={cn(
                        "mt-2 max-w-[5.25rem] font-sans text-[10px] font-medium leading-tight sm:text-[11px]",
                        complete && "text-emerald-700 dark:text-emerald-300",
                        current && "text-amber-800 dark:text-amber-200",
                        rejectedHere && "text-rose-700 dark:text-rose-300",
                        future && "text-slate-400 dark:text-slate-500",
                      )}
                    >
                      {rejectedHere ? "Rejected" : step.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      <div className="sm:hidden">
        <ol className="relative space-y-0 pl-1">
          <div className="pointer-events-none absolute bottom-3 left-[1.6rem] top-3 z-0 w-1.5 -translate-x-1/2 rounded-full bg-slate-200 dark:bg-slate-700" />
          <motion.div
            className={cn(
              "pointer-events-none absolute left-[1.6rem] top-3 z-0 w-1.5 -translate-x-1/2 origin-top rounded-full",
              rejected ? "bg-rose-400 dark:bg-rose-500" : "bg-emerald-500 dark:bg-emerald-400",
            )}
            initial={{ scaleY: 0 }}
            animate={{ scaleY: progress }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            style={{ height: `calc(100% - 1.5rem)` }}
          />
          {steps.map((step, index) => {
            const { complete, current, rejectedHere, future } = stepState(index);
            const isLast = index === lastIndex;
            const isOpen = expanded === step.key;
            const Icon = rejectedHere
              ? X
              : (PROCUREMENT_STEP_ICONS[step.key] ?? FilePenLine);

            return (
              <li
                key={step.key}
                className={cn("relative z-10 flex items-start gap-3", !isLast && "pb-5")}
              >
                <button
                  type="button"
                  disabled={!request}
                  onClick={() => toggle(step.key)}
                  className={cn(
                    "flex min-w-0 flex-1 items-start gap-3 rounded-lg text-left",
                    request && "cursor-pointer",
                    isOpen && "bg-white/60 dark:bg-slate-800/50",
                  )}
                >
                  <StepCircle
                    Icon={Icon}
                    complete={complete}
                    current={current}
                    rejectedHere={rejectedHere}
                    future={future}
                    scale={current || rejectedHere ? 1.06 : 1}
                  />
                  <div className="min-w-0 pt-2">
                    <p
                      className={cn(
                        "font-sans text-sm font-medium leading-tight",
                        complete && "text-emerald-700 dark:text-emerald-300",
                        current && "text-amber-800 dark:text-amber-200",
                        rejectedHere && "text-rose-700 dark:text-rose-300",
                        future && "text-slate-400 dark:text-slate-500",
                      )}
                    >
                      {rejectedHere ? "Rejected" : step.label}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <AnimatePresence initial={false}>
        {request && expanded && (
          <motion.div
            key={expanded}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-4 rounded-lg border border-slate-200 bg-white/90 p-3 dark:border-border dark:bg-card/80">
              <p className="mb-2 font-sans text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {steps.find((step) => step.key === expanded)?.label ?? "Details"}
              </p>
              <StageDetails stepKey={expanded} request={request} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {rejected && rejectionReason && (
        <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-sans text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
          Rejection reason: {rejectionReason}
        </p>
      )}
      {!rejected &&
        rejectionReason &&
        status === "QUOTATIONS_ADDED" && (
          <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-sans text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
            Returned by COO: {rejectionReason}
          </p>
        )}
    </div>
  );
}
