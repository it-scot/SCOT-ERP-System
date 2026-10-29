import { cn } from "@/lib/utils";

export function UnreadBadge({
  count,
  className,
}: {
  count: number;
  className?: string;
}) {
  if (!count) return null;
  const label = count > 99 ? "99+" : String(count);
  return (
    <span
      className={cn(
        "inline-flex min-w-5 items-center justify-center rounded-full bg-gold px-1.5 py-0.5 text-[10px] font-bold leading-none text-gold-foreground shadow-sm",
        className,
      )}
      aria-label={`${count} unread ${count === 1 ? "message" : "messages"}`}
    >
      {label}
    </span>
  );
}
