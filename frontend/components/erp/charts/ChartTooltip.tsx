"use client";

import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Solid, theme-aware shell so chart content never shows through the tooltip. */
export const chartTooltipShellClassName =
  "pointer-events-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 shadow-lg dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";

/** Clear Recharts default chrome — our shell owns background/border/shadow. */
export const chartTooltipContentStyle: CSSProperties = {
  background: "transparent",
  border: "none",
  boxShadow: "none",
  padding: 0,
};

export const chartTooltipWrapperStyle: CSSProperties = {
  zIndex: 40,
  outline: "none",
  pointerEvents: "none",
};

/** Shared props for donut/pie tooltips — offset away from the center label. */
export const donutTooltipProps = {
  cursor: false as const,
  offset: 20,
  allowEscapeViewBox: { x: true, y: true },
  wrapperStyle: chartTooltipWrapperStyle,
  contentStyle: chartTooltipContentStyle,
};

/** Shared props for bar/line tooltips. */
export const cartesianTooltipProps = {
  wrapperStyle: chartTooltipWrapperStyle,
  contentStyle: chartTooltipContentStyle,
};

export function ChartTooltipShell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn(chartTooltipShellClassName, className)}>{children}</div>;
}
