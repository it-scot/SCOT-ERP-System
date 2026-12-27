import { cn } from "@/lib/utils";

export type Status =
  | "Pending"
  | "Open"
  | "Approved"
  | "Resolved"
  | "Closed"
  | "In-Progress"
  | "Reopened"
  | "Critical"
  | "High"
  | "Medium"
  | "Low"
  | "Active"
  | "On Leave"
  | "Assigned"
  | "Repair"
  | "Permanent"
  | "Probation"
  | "Probationary"
  | "Contract"
  | "Intern"
  | "Trainee"
  | "Resigned"
  | "Terminated"
  | "Dismissed"
  | "Present"
  | "Late"
  | "Absent"
  | "Holiday"
  | "On-site"
  | "Remote"
  | "Work log"
  | "Maintenance"
  | "Installation"
  | "Meeting";

const map: Record<string, string> = {
  pending:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  success:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  info: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  critical:
    "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
};

const pending = new Set([
  "Pending",
  "Open",
  "Reopened",
  "On Leave",
  "Repair",
  "Under Repair",
  "Probation",
  "Probationary",
  "Contract",
  "Intern",
  "Trainee",
  "Late",
  "Holiday",
  "Low",
  "Remote",
  "Maintenance",
  "Meeting",
  "Work log",
  "Fair",
  "Quotations",
  "Quotations added",
  "Sent to DI",
  "Pending COO",
  "Temporary",
  "Internal",
  "External",
  "Cancelled",
]);
const success = new Set([
  "Approved",
  "Resolved",
  "Closed",
  "Active",
  "Permanent",
  "Present",
  "Installation",
  "Available",
  "Excellent",
  "Good",
  "Completed",
  "Reviewed",
  "Verified",
  "COO approved",
  "Purchased",
  "Handed over",
]);
const info = new Set([
  "In-Progress",
  "In Progress",
  "On Annual Leave",
  "Assigned",
  "Medium",
  "On-site",
  "Network",
  "Hardware",
  "Software",
  "IT",
  "Non-IT",
]);

const tone = (s: string) =>
  pending.has(s) ? "pending" : success.has(s) ? "success" : info.has(s) ? "info" : "critical";

export function StatusPill({ status, className }: { status: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium", map[tone(status)], className)}>
      <span className="size-1.5 rounded-full bg-current opacity-70" />
      {status}
    </span>
  );
}
