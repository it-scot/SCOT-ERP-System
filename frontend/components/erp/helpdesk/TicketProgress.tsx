"use client";

import { motion } from "framer-motion";
import {
  TICKET_STATUS_FLOW,
  TICKET_STATUS_LABELS,
  ticketStatusIndex,
  type TicketStatus,
} from "@/lib/tickets";
import { cn } from "@/lib/utils";

export function TicketProgress({ status }: { status: TicketStatus }) {
  const current = ticketStatusIndex(status);
  const pct = current / (TICKET_STATUS_FLOW.length - 1);

  return (
    <div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-muted">
        <motion.div
          className="h-full rounded-full bg-gold"
          initial={false}
          animate={{ width: `${Math.max(8, pct * 100)}%` }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        />
      </div>
      <ol className="grid grid-cols-4 gap-1">
        {TICKET_STATUS_FLOW.map((step, index) => {
          const done = index <= current;
          const active = index === current;
          return (
            <li key={step} className="flex flex-col items-center gap-1.5 text-center">
              <motion.span
                layout
                className={cn(
                  "grid size-6 place-items-center rounded-full border text-[10px] font-semibold",
                  done
                    ? "border-gold bg-gold text-gold-foreground"
                    : "border-slate-200 bg-card text-slate-400 dark:border-border",
                  active && "ring-2 ring-gold/40",
                )}
              >
                {index + 1}
              </motion.span>
              <span
                className={cn(
                  "font-sans text-[10px] leading-tight sm:text-xs",
                  done ? "font-medium text-slate-800 dark:text-slate-100" : "text-slate-400",
                )}
              >
                {step === "OPEN" && status === "REOPENED" ? "Reopened" : TICKET_STATUS_LABELS[step]}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
