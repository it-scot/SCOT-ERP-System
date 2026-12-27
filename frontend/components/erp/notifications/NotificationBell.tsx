"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeftRight,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  Check,
  CheckCheck,
  CheckSquare,
  Clock,
  FileText,
  Inbox,
  Laptop,
  Mail,
  MessageSquare,
  Receipt,
  RefreshCw,
  ShieldAlert,
  ShoppingCart,
  Ticket,
  UserMinus,
  UserPlus,
  Wrench,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ComponentType } from "react";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { WriteButton } from "@/components/erp/WriteButton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useSyncLeaveFromNotifications } from "@/hooks/use-leave";
import {
  useClearReadNotifications,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from "@/hooks/use-notifications";
import {
  assetWarrantyNotificationHref,
  attendanceNotificationHref,
  bookingNotificationHref,
  getNotificationBadgeMeta,
  helpdeskTicketHref,
  interDeptNotificationHref,
  isAssetDocumentNotification,
  isAssetWarrantyNotification,
  isAttendanceNotification,
  isBookingNotification,
  isFeedbackNotification,
  isInterDeptNotification,
  isLeaveApprovalsNotification,
  isLeaveHrInfoNotification,
  isLeaveNotification,
  isLibraryNotification,
  isOnboardingNotification,
  isPolicyNotification,
  isProcurementNotification,
  isProfileDocumentNotification,
  isStaffRequestNotification,
  isTaskNotification,
  leaveApprovalsHref,
  leaveRequestHref,
  libraryNotificationHref,
  onboardingNotificationHref,
  policyNotificationHref,
  procurementRequestHref,
  profileDocumentNotificationHref,
  staffRequestNotificationHref,
  taskNotificationHref,
  type AppNotification,
  type NotificationBadgeTone,
  type NotificationIconKey,
} from "@/lib/notifications";
import { formatTicketDate } from "@/lib/tickets";
import { cn } from "@/lib/utils";

const ICON_MAP: Record<NotificationIconKey, ComponentType<{ className?: string }>> = {
  bell: Bell,
  book: BookOpen,
  ticket: Ticket,
  message: MessageSquare,
  calendar: Calendar,
  "check-square": CheckSquare,
  arrows: ArrowLeftRight,
  shopping: ShoppingCart,
  laptop: Laptop,
  wrench: Wrench,
  shield: ShieldAlert,
  "file-text": FileText,
  "user-plus": UserPlus,
  "user-minus": UserMinus,
  clock: Clock,
  mail: Mail,
  receipt: Receipt,
  building: Building2,
};

const STATUS_PILL_STYLES: Record<NotificationBadgeTone, string> = {
  urgent:
    "border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-700/80 dark:bg-rose-950/70 dark:text-rose-200",
  danger:
    "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300",
  warning:
    "border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-700/80 dark:bg-amber-950/70 dark:text-amber-200",
  success:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300",
  info:
    "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/80 dark:bg-sky-950/60 dark:text-sky-300",
  neutral:
    "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300",
};

const ICON_CHIP_STYLES: Record<NotificationBadgeTone, string> = {
  urgent: "bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300",
  danger: "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300",
  warning: "bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300",
  success:
    "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  info: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  neutral: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

export function NotificationBell({ userId }: { userId: string | null }) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { view, setView } = useDashboardView();
  const actor = useDashboardActor();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const query = useNotifications(userId);
  useSyncLeaveFromNotifications(userId);
  const markRead = useMarkNotificationRead(userId);
  const markAll = useMarkAllNotificationsRead(userId);
  const clearRead = useClearReadNotifications(userId);
  const items = query.data?.items ?? [];
  const unread = query.data?.unreadCount ?? 0;
  const readCount = query.data?.readCount ?? 0;
  const badge = unread > 99 ? "99+" : String(unread);
  const visibleItems =
    filter === "unread" ? items.filter((item) => !item.isRead) : items;

  const navigateForItem = (item: AppNotification, clickedAt: number) => {
    if (!item.isRead) markRead.mutate(item.id);
    setOpen(false);
    const role = actor.user?.role ?? null;

    if (item.leaveRequestId || isLeaveNotification(item.type)) {
      const yearMatch = /\b(20\d{2})\b/.exec(`${item.title} ${item.message}`);
      const yearQs = yearMatch ? `&year=${yearMatch[1]}` : "";
      if (
        item.type === "ANNUAL_LEAVE_SUBMISSION_SUBMITTED" ||
        item.type === "ANNUAL_LEAVE_CHANGE_REQUESTED"
      ) {
        if (role === "HR") setView("HR");
        router.push(`/leaves/approvals?tab=annual${yearQs}`);
        return;
      }
      if (
        item.type === "ANNUAL_LEAVE_SUBMISSION_OPENED" ||
        item.type === "ANNUAL_LEAVE_SUBMISSION_APPROVED" ||
        item.type === "ANNUAL_LEAVE_SUBMISSION_REJECTED" ||
        item.type === "ANNUAL_LEAVE_CHANGE_APPROVED" ||
        item.type === "ANNUAL_LEAVE_CHANGE_REJECTED"
      ) {
        if (item.title.startsWith("Team ")) {
          if (role === "COO") {
            setView("COO");
            router.push(`/approvals?tab=leave&subtab=annual${yearQs}`);
            return;
          }
          if (role === "HOD") setView("HOD");
          router.push(`/leaves/approvals?tab=annual${yearQs}`);
          return;
        }
        router.push(`/leaves?annual=1${yearQs}`);
        return;
      }
      if (item.type === "ANNUAL_LEAVE_QUARTER_REMINDER") {
        router.push("/leaves");
        return;
      }
      if (isLeaveApprovalsNotification(item.type)) {
        if (role === "COO") setView("COO");
        else if (role === "HR") setView("HR");
        else if (role === "HOD") setView("HOD");
        router.push(leaveApprovalsHref(item.leaveRequestId, role));
        return;
      }
      if (role === "HR" && isLeaveHrInfoNotification(item.type)) {
        setView("HR");
        router.push(leaveApprovalsHref(item.leaveRequestId, role));
        return;
      }
      router.push(leaveRequestHref(item.leaveRequestId));
      return;
    }

    if (item.taskId || isTaskNotification(item.type)) {
      router.push(taskNotificationHref(item.taskId));
      return;
    }

    if (item.interDeptRequestId || isInterDeptNotification(item.type)) {
      if (role === "HOD") setView("HOD");
      router.push(interDeptNotificationHref(item.interDeptRequestId));
      return;
    }

    if (item.procurementRequestId || isProcurementNotification(item.type)) {
      if (role === "COO") setView("COO");
      else if (role === "ADMIN_LOGISTICS") setView("ADMIN_LOGISTICS");
      else if (role === "DI") setView("DI");
      router.push(procurementRequestHref(role, item.procurementRequestId));
      return;
    }

    if (item.policyDocumentId || isPolicyNotification(item.type)) {
      if (role === "COO") setView("COO");
      else if (role === "HR") setView("HR");
      router.push(policyNotificationHref(item.policyDocumentId, role));
      return;
    }

    if (isBookingNotification(item.type)) {
      router.push(bookingNotificationHref(item.message));
      return;
    }

    if (isLibraryNotification(item.type)) {
      router.push(libraryNotificationHref(item.type, item.title));
      return;
    }

    if (isProfileDocumentNotification(item.type)) {
      router.push(profileDocumentNotificationHref(item.type));
      return;
    }

    if (isAssetWarrantyNotification(item.type)) {
      if (role === "ADMIN_LOGISTICS") {
        setView("ADMIN_LOGISTICS");
        router.push(
          item.assetId
            ? `/inventory?asset=${encodeURIComponent(item.assetId)}`
            : "/inventory",
        );
        return;
      }
      setView("DI");
      router.push(assetWarrantyNotificationHref(item.assetId));
      return;
    }

    if (
      item.assetDocumentId ||
      item.assetId ||
      isAssetDocumentNotification(item.type)
    ) {
      if (view === "DI") {
        router.push(
          item.assetId
            ? `/assets?asset=${encodeURIComponent(item.assetId)}`
            : "/assets",
        );
      } else if (view === "ADMIN_LOGISTICS") {
        router.push(
          item.assetId
            ? `/inventory?asset=${encodeURIComponent(item.assetId)}`
            : "/inventory",
        );
      } else if (view === "HR") {
        router.push("/staff");
      } else if (view === "COO") {
        router.push("/my-assets");
      } else {
        router.push("/profile?tab=assets");
      }
      return;
    }

    if (isAttendanceNotification(item.type)) {
      router.push(
        attendanceNotificationHref(item.message, clickedAt, item.type),
      );
      return;
    }

    if (
      item.staffRequestId ||
      item.resignationRequestId ||
      isStaffRequestNotification(item.type)
    ) {
      const href = staffRequestNotificationHref(
        item.type,
        role ?? view,
        item.resignationRequestId,
      );
      if (href.startsWith("/recruitment")) {
        if (role === "HR") setView("HR");
        else if (role === "DI") setView("DI");
        else if (role === "ADMIN_LOGISTICS") setView("ADMIN_LOGISTICS");
        else if (role === "HOD") setView("HOD");
        else if (role === "COO") setView("COO");
      }
      router.push(href);
      return;
    }

    if (item.onboardingCandidateId || isOnboardingNotification(item.type)) {
      if (role === "HR") setView("HR");
      else if (role === "DI") setView("DI");
      else if (role === "ADMIN_LOGISTICS") setView("ADMIN_LOGISTICS");
      else if (role === "HOD") setView("HOD");
      else if (role === "COO") setView("COO");
      router.push(onboardingNotificationHref(item.onboardingCandidateId));
      return;
    }

    router.push(
      helpdeskTicketHref(item.ticketId, {
        feedback: isFeedbackNotification(item.type),
        focus: clickedAt,
      }),
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "relative grid size-10 sm:size-9 place-items-center rounded-lg transition-colors hover:bg-muted",
            unread > 0 && "text-amber-600 dark:text-gold",
          )}
          aria-label={
            unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
          }
        >
          {unread > 0 && !reduceMotion && (
            <motion.span
              aria-hidden
              className="pointer-events-none absolute inset-1 rounded-lg bg-gold/25"
              animate={{ scale: [1, 1.25, 1], opacity: [0.5, 0, 0.5] }}
              transition={{ duration: 1.9, repeat: Infinity, ease: "easeInOut" }}
            />
          )}
          <motion.span
            animate={
              unread > 0 && !reduceMotion
                ? { rotate: [0, -16, 14, -10, 8, 0] }
                : { rotate: 0 }
            }
            transition={{
              duration: 1.05,
              repeat: unread > 0 ? Infinity : 0,
              repeatDelay: 1.4,
              ease: "easeInOut",
            }}
            style={{ transformOrigin: "50% 15%" }}
            className="relative inline-flex"
          >
            <Bell className="size-[18px]" />
          </motion.span>
          {unread > 0 && (
            <span
              className="absolute -top-0.5 -right-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-gold px-1 py-0.5 text-[10px] font-bold leading-none text-gold-foreground shadow-sm"
              aria-hidden
            >
              {badge}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={8}
        className="w-[min(24rem,calc(100vw-1rem))] overflow-hidden p-0 dark:border-border"
      >
        <div className="border-b px-3.5 py-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                Notifications
              </p>
              <p className="font-sans text-[11px] text-slate-500">
                {unread > 0 ? `${unread} unread` : "You're up to date"}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              {unread > 0 && (
                <WriteButton
                  type="button"
                  pending={markAll.isPending}
                  onClick={() => markAll.mutate()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-steel hover:underline disabled:opacity-60 dark:text-primary"
                >
                  <CheckCheck className="size-3" />
                  Mark all read
                </WriteButton>
              )}
              {readCount > 0 && (
                <WriteButton
                  type="button"
                  pending={clearRead.isPending}
                  onClick={() => clearRead.mutate()}
                  className="text-[11px] font-medium text-slate-500 hover:text-rose-600 hover:underline disabled:opacity-60 dark:text-slate-400 dark:hover:text-rose-400"
                >
                  Clear read
                </WriteButton>
              )}
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                filter === "all"
                  ? "bg-navy text-white dark:bg-gold dark:text-gold-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              All ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                filter === "unread"
                  ? "bg-navy text-white dark:bg-gold dark:text-gold-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              Unread ({unread})
            </button>
          </div>
        </div>

        <div className="max-h-[min(26rem,calc(100dvh-10rem))] overflow-y-auto overscroll-contain">
          {!userId ? (
            <p className="p-4 text-sm text-slate-500">Loading identity…</p>
          ) : query.isLoading ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={index}
                  className="h-16 animate-pulse rounded-xl bg-muted"
                />
              ))}
            </div>
          ) : query.isError ? (
            <div className="flex flex-col items-center px-6 py-8 text-center">
              <span className="grid size-11 place-items-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
                <AlertCircle className="size-5" />
              </span>
              <p className="mt-2.5 font-sans text-sm font-medium text-slate-800 dark:text-slate-100">
                Could not load notifications
              </p>
              <button
                type="button"
                onClick={() => void query.refetch()}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-muted dark:text-slate-200"
              >
                <RefreshCw className="size-3.5" />
                Retry
              </button>
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-navy/5 text-steel dark:bg-gold/10 dark:text-gold">
                <Inbox className="size-6" />
              </span>
              <p className="mt-3 font-sans text-sm font-medium text-slate-800 dark:text-slate-100">
                {filter === "unread"
                  ? "No unread notifications"
                  : "You're all caught up"}
              </p>
              <p className="mt-1 font-sans text-xs text-slate-500">
                Updates for leaves, helpdesk, library, assets, tasks, bookings,
                onboarding, and HR requests appear here.
              </p>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {visibleItems.map((item) => {
                const meta = getNotificationBadgeMeta(item);
                const Icon = ICON_MAP[meta.icon];
                return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    className={cn(
                      "group relative border-b last:border-0 transition-colors hover:bg-muted/70",
                      !item.isRead && "bg-amber-50/70 dark:bg-amber-950/20",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => navigateForItem(item, Date.now())}
                      className="flex w-full items-start gap-2.5 px-3.5 py-3 text-left"
                    >
                      <span
                        className={cn(
                          "mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg",
                          ICON_CHIP_STYLES[meta.tone],
                        )}
                      >
                        <Icon className="size-3.5" />
                      </span>
                      <div className="min-w-0 flex-1 pr-5">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="inline-flex items-center rounded-full border border-slate-200/90 bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-slate-600 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300">
                            {meta.moduleTag}
                          </span>
                          {meta.statusTag && (
                            <span
                              className={cn(
                                "inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none",
                                STATUS_PILL_STYLES[meta.tone],
                              )}
                            >
                              {meta.statusTag}
                            </span>
                          )}
                          {!item.isRead && (
                            <span
                              className="ml-0.5 size-1.5 shrink-0 rounded-full bg-amber-500"
                              aria-hidden
                            />
                          )}
                        </div>
                        <p className="mt-1 break-words font-sans text-xs font-semibold leading-snug text-slate-900 dark:text-slate-100">
                          {item.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 break-words font-sans text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {item.message}
                        </p>
                        <p className="mt-1 font-sans text-[10px] text-slate-400">
                          {formatTicketDate(item.createdAt)}
                          {item.ticket?.ticketNo
                            ? ` · ${item.ticket.ticketNo}`
                            : ""}
                        </p>
                      </div>
                    </button>

                    {!item.isRead && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          markRead.mutate(item.id);
                        }}
                        title="Mark as read"
                        aria-label="Mark notification as read"
                        className="absolute top-2.5 right-2 grid size-7 place-items-center rounded-md text-slate-400 opacity-90 transition-colors hover:bg-background hover:text-emerald-600 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                      >
                        <Check className="size-3.5" />
                      </button>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}
        </div>

        {unread > items.filter((n) => !n.isRead).length && (
          <div className="border-t bg-muted/40 px-3.5 py-1.5 text-center text-[10px] text-muted-foreground">
            Showing latest 50 notifications ({unread} total unread)
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
