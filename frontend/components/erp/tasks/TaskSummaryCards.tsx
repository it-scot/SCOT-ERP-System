import { AlertTriangle, CheckCircle2, ClipboardList, Clock3 } from "lucide-react";
import type { TaskSummary } from "@/lib/tasks";

const CARDS = [
  { key: "total" as const, label: "Total", icon: ClipboardList },
  { key: "completed" as const, label: "Completed", icon: CheckCircle2 },
  { key: "pending" as const, label: "Pending", icon: Clock3 },
  { key: "overdue" as const, label: "Overdue", icon: AlertTriangle },
];

export function TaskSummaryCards({
  data,
  loading,
}: {
  data?: TaskSummary;
  loading?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {CARDS.map((card) => (
        <div
          key={card.key}
          className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md dark:border-border dark:bg-card/90"
        >
          <div className="flex items-center gap-2 font-sans text-xs text-slate-500 dark:text-slate-400">
            <card.icon className="size-3.5" />
            {card.label}
          </div>
          <div className="mt-3 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {loading ? "…" : String(data?.[card.key] ?? 0)}
          </div>
        </div>
      ))}
    </div>
  );
}
