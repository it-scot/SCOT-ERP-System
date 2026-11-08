"use client";

import {
  CalendarOff,
  Clock3,
  Plane,
  Timer,
  UserCheck,
  UserX,
  type LucideIcon,
} from "lucide-react";
import { OverviewSummaryCards } from "@/components/erp/overview/OverviewPrimitives";

export function SummaryStrip({
  summary,
  loading,
}: {
  summary: {
    present: number;
    late: number;
    absent: number;
    onLeave: number;
    totalOtHours: number;
    offDayPunches: number;
  };
  loading?: boolean;
}) {
  const cards: Array<{
    label: string;
    value: string | number;
    icon: LucideIcon;
    tone: string;
  }> = [
    {
      label: "Present",
      value: summary.present,
      icon: UserCheck,
      tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
    },
    {
      label: "Late",
      value: summary.late,
      icon: Clock3,
      tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
    },
    {
      label: "Absent",
      value: summary.absent,
      icon: UserX,
      tone: "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
    },
    {
      label: "On Leave",
      value: summary.onLeave,
      icon: Plane,
      tone: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
    },
    {
      label: "OT Hours",
      value: summary.totalOtHours.toFixed(1),
      icon: Timer,
      tone: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300",
    },
    {
      label: "Off-day",
      value: summary.offDayPunches,
      icon: CalendarOff,
      tone: "bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300",
    },
  ];

  return (
    <OverviewSummaryCards
      cards={cards}
      loading={loading}
      columnsClassName="grid-cols-2 sm:grid-cols-3 xl:grid-cols-6"
    />
  );
}
