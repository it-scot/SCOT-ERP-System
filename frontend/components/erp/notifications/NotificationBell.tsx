"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Bell, BookOpen, CheckCheck, Inbox } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { WriteButton } from "@/components/erp/WriteButton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  useClearReadNotifications,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from "@/hooks/use-notifications";
import { useSyncLeaveFromNotifications } from "@/hooks/use-leave";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  assetWarrantyNotificationHref,
  attendanceNotificationHref,
  helpdeskTicketHref,
  interDeptNotificationHref,
  isAssetDocumentNotification,
  isAssetWarrantyNotification,
  isAttendanceNotification,
  isBookingNotification,
  isFeedbackNotification,
  isInterDeptNotification,
  isLeaveNotification,
  isLeaveApprovalsNotification,
  isLeaveHrInfoNotification,
  isLibraryNotification,
  isOnboardingNotification,
  isPolicyNotification,
  isStaffRequestNotification,
  libraryNotificationHref,
  onboardingNotificationHref,
  staffRequestNotificationHref,
  isProcurementNotification,
  isTaskNotification,
  leaveApprovalsHref,
  leaveRequestHref,
  policyNotificationHref,
  procurementRequestHref,
  taskNotificationHref,
} from "@/lib/notifications";
import { formatTicketDate } from "@/lib/tickets";
import { cn } from "@/lib/utils";

export function NotificationBell({ userId }: { userId: string | null }) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { view, setView } = useDashboardView();
  const actor = useDashboardActor();
  const [open, setOpen] = useState(false);
  const query = useNotifications(userId);
  useSyncLeaveFromNotifications(userId);
  const markRead = useMarkNotificationRead(userId);
  const markAll = useMarkAllNotificationsRead(userId);
  const clearRead = useClearReadNotifications(userId);
  const items = query.data?.items ?? [];
  const unread = query.data?.unreadCount ?? 0;
  const readCount = query.data?.readCount ?? 0;
  const badge = unread > 99 ? "99+" : String(unread);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "relative grid size-9 place-items-center rounded-lg transition-colors hover:bg-muted",
            unread > 0 && "text-amber-600 dark:text-gold",
          )}
          aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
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
        className="w-[min(22rem,calc(100vw-2rem))] overflow-hidden p-0 dark:border-border"
      >
        <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
          <div>
            <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
              Notifications
            </p>
            <p className="font-sans text-[11px] text-slate-500">
              {unread > 0 ? `${unread} unread` : "You're up to date"}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            {unread > 0 && (
              <WriteButton
                type="button"
                pending={markAll.isPending}
                onClick={() => markAll.mutate()}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-steel hover:underline disabled:opacity-60 dark:text-primary"
              >
                <CheckCheck className="size-3" />
                Mark all as read
              </WriteButton>
            )}
            {readCount > 0 && (
              <WriteButton
                type="button"
                pending={clearRead.isPending}
                onClick={() => clearRead.mutate()}
                className="text-[11px] font-medium text-slate-500 hover:text-rose-600 hover:underline disabled:opacity-60 dark:text-slate-400 dark:hover:text-rose-400"
              >
                Clear all read
              </WriteButton>
            )}
          </div>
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
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-navy/5 text-steel dark:bg-gold/10 dark:text-gold">
                <Inbox className="size-6" />
              </span>
              <p className="mt-3 font-sans text-sm font-medium text-slate-800 dark:text-slate-100">
                You&apos;re all caught up
              </p>
              <p className="mt-1 font-sans text-xs text-slate-500">
                Ticket updates, leave decisions, procurement, and queue alerts will show up here.
              </p>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {items.map((item) => (
                <motion.button
                  key={item.id}
                  type="button"
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  onClick={() => {
                    if (!item.isRead) markRead.mutate(item.id);
                    setOpen(false);
                    if (item.leaveRequestId || isLeaveNotification(item.type)) {
                      const role = actor.user?.role ?? null;
                      if (item.type === "ANNUAL_LEAVE_SUBMISSION_SUBMITTED") {
                        if (role === "HR") setView("HR");
                        router.push("/leaves/approvals?tab=annual");
                        return;
                      }
                      if (
                        item.type === "ANNUAL_LEAVE_SUBMISSION_OPENED" ||
                        item.type === "ANNUAL_LEAVE_SUBMISSION_APPROVED" ||
                        item.type === "ANNUAL_LEAVE_SUBMISSION_REJECTED"
                      ) {
                        router.push("/leaves?annual=1");
                        return;
                      }
                      if (isLeaveApprovalsNotification(item.type)) {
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
                      if ((actor.user?.role ?? null) === "HOD") setView("HOD");
                      router.push(interDeptNotificationHref(item.interDeptRequestId));
                      return;
                    }
                    if (item.procurementRequestId || isProcurementNotification(item.type)) {
                      const role = actor.user?.role ?? null;
                      if (role === "ADMIN_LOGISTICS") setView("ADMIN_LOGISTICS");
                      if (role === "DI") setView("DI");
                      router.push(procurementRequestHref(role, item.procurementRequestId));
                      return;
                    }
                    if (item.policyDocumentId || isPolicyNotification(item.type)) {
                      const role = actor.user?.role ?? null;
                      if (role === "COO") setView("COO");
                      if (role === "HR") setView("HR");
                      router.push(policyNotificationHref(item.policyDocumentId, role));
                      return;
                    }
                    if (isBookingNotification(item.type)) {
                      router.push("/bookings");
                      return;
                    }
                    if (isLibraryNotification(item.type)) {
                      router.push(libraryNotificationHref(item.type));
                      return;
                    }
                    if (isAssetWarrantyNotification(item.type)) {
                      const role = actor.user?.role ?? null;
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
                    if (item.assetDocumentId || isAssetDocumentNotification(item.type)) {
                      if (view === "DI") router.push("/assets");
                      else if (view === "ADMIN_LOGISTICS") router.push("/inventory");
                      else if (view === "HR") router.push("/staff");
                      else if (view === "COO") router.push("/my-assets");
                      else router.push("/profile?tab=assets");
                      return;
                    }
                    if (isAttendanceNotification(item.type)) {
                      router.push(attendanceNotificationHref(item.message, Date.now()));
                      return;
                    }
                    if (
                      item.staffRequestId ||
                      item.resignationRequestId ||
                      isStaffRequestNotification(item.type)
                    ) {
                      const role = actor.user?.role ?? null;
                      const href = staffRequestNotificationHref(item.type, role ?? view);
                      if (href.startsWith("/recruitment")) {
                        if (role === "HR") setView("HR");
                        if (role === "DI") setView("DI");
                        if (role === "ADMIN_LOGISTICS") setView("ADMIN_LOGISTICS");
                        if (role === "HOD") setView("HOD");
                        if (role === "COO") setView("COO");
                      }
                      router.push(href);
                      return;
                    }
                    if (item.onboardingCandidateId || isOnboardingNotification(item.type)) {
                      const role = actor.user?.role ?? null;
                      if (role === "HR") setView("HR");
                      if (role === "DI") setView("DI");
                      if (role === "ADMIN_LOGISTICS") setView("ADMIN_LOGISTICS");
                      if (role === "HOD") setView("HOD");
                      if (role === "COO") setView("COO");
                      router.push(onboardingNotificationHref(item.onboardingCandidateId));
                      return;
                    }
                    if (!item.ticketId) return;
                    router.push(
                      helpdeskTicketHref(item.ticketId, {
                        feedback: isFeedbackNotification(item.type),
                        focus: Date.now(),
                      }),
                    );
                  }}
                  className={cn(
                    "block w-full border-b px-4 py-3 text-left last:border-0 hover:bg-muted/70",
                    !item.isRead && "bg-amber-50/70 dark:bg-amber-950/20",
                  )}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.title}
                    </p>
                    {item.type === "LIBRARY_BOOK_DUE_REMINDER" && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200">
                        <Bell className="size-2.5" />
                        Due Tomorrow
                      </span>
                    )}
                    {isLibraryNotification(item.type) &&
                      item.type !== "LIBRARY_BOOK_DUE_REMINDER" && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                          <BookOpen className="size-2.5" />
                          Library
                        </span>
                      )}
                  </div>
                  <p className="mt-0.5 font-sans text-xs text-slate-600 dark:text-slate-300">
                    {item.message}
                  </p>
                  <p className="mt-1 font-sans text-[11px] text-slate-400">
                    {formatTicketDate(item.createdAt)}
                    {item.ticket?.ticketNo ? ` · ${item.ticket.ticketNo}` : ""}
                  </p>
                </motion.button>
              ))}
            </AnimatePresence>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
