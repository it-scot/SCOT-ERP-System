import { LEAVE_STATUS_LABELS, type LeaveStatus } from "@/lib/leave";
import { cn } from "@/lib/utils";

const PENDING_TONE =
  "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";

const TONE: Record<LeaveStatus, string> = {
  PENDING_SUPERVISOR: PENDING_TONE,
  PENDING_HOD: PENDING_TONE,
  PENDING_HR: PENDING_TONE,
  APPROVED:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  REJECTED:
    "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  CANCELLED:
    "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-600",
};

export function LeaveStatusBadge({
  status,
  className,
}: {
  status: LeaveStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
        TONE[status],
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current opacity-70" />
      {LEAVE_STATUS_LABELS[status]}
    </span>
  );
}
