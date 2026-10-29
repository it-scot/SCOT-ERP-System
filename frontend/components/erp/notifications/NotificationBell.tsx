"use client";

import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from "@/hooks/use-notifications";
import { formatTicketDate } from "@/lib/tickets";
import { cn } from "@/lib/utils";

export function NotificationBell({ userId }: { userId: string | null }) {
  const router = useRouter();
  const query = useNotifications(userId);
  const markRead = useMarkNotificationRead(userId);
  const markAll = useMarkAllNotificationsRead(userId);
  const items = query.data?.items ?? [];
  const unread = query.data?.unreadCount ?? 0;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative grid size-9 place-items-center rounded-lg hover:bg-muted"
          aria-label="Notifications"
        >
          <Bell className="size-[18px]" />
          {unread > 0 && (
            <span className="absolute top-2 right-2 flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-gold opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-gold" />
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(22rem,calc(100vw-2rem))] p-0 dark:border-border"
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">Notifications</p>
            <p className="font-sans text-[11px] text-slate-500">
              {unread > 0 ? `${unread} unread` : "You're up to date"}
            </p>
          </div>
          {unread > 0 && (
            <button
              type="button"
              onClick={() => markAll.mutate()}
              className="text-xs font-medium text-steel hover:underline dark:text-primary"
            >
              Mark all read
            </button>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {!userId ? (
            <p className="p-4 text-sm text-slate-500">Loading identity…</p>
          ) : query.isLoading ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="h-14 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="p-6 text-center font-sans text-sm text-slate-500">No notifications yet.</p>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (!item.isRead) markRead.mutate(item.id);
                  router.push("/helpdesk");
                }}
                className={cn(
                  "block w-full border-b px-4 py-3 text-left last:border-0 hover:bg-muted/70",
                  !item.isRead && "bg-amber-50/70 dark:bg-amber-950/20",
                )}
              >
                <p className="font-sans text-sm font-medium text-slate-900 dark:text-slate-100">{item.title}</p>
                <p className="mt-0.5 font-sans text-xs text-slate-600 dark:text-slate-300">{item.message}</p>
                <p className="mt-1 font-sans text-[11px] text-slate-400">{formatTicketDate(item.createdAt)}</p>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
