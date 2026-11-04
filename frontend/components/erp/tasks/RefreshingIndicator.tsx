import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

export function RefreshingIndicator({
  active,
  className,
}: {
  active: boolean;
  className?: string;
}) {
  if (!active) return null;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/80 px-2.5 py-1 font-sans text-[11px] text-slate-500 dark:border-border dark:bg-card/80 dark:text-slate-400",
        className,
      )}
    >
      <RefreshCw className="size-3 animate-spin text-steel dark:text-gold" />
      Updating
    </span>
  );
}
