"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { io, type Socket } from "socket.io-client";
import { toast } from "sonner";
import { bindLeaveRealtime } from "@/hooks/use-leave-socket";
import { notificationKeys } from "@/hooks/use-notifications";
import { bindTicketRealtime } from "@/hooks/use-ticket-socket";
import type { AppNotification, NotificationList, NotificationType } from "@/lib/notifications";

const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api").replace(
  /\/api\/?$/,
  "",
);

function readString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function toNotification(value: unknown): AppNotification | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = readString(row.id);
  const userId = readString(row.userId);
  const type = readString(row.type);
  const title = readString(row.title);
  const message = typeof row.message === "string" ? row.message : null;
  const createdAt = readString(row.createdAt);
  if (!id || !userId || !type || !title || message === null || !createdAt) return null;
  if (typeof row.isRead !== "boolean") return null;

  const ticket =
    row.ticket && typeof row.ticket === "object"
      ? (row.ticket as AppNotification["ticket"])
      : null;
  const procurementRequest =
    row.procurementRequest && typeof row.procurementRequest === "object"
      ? (row.procurementRequest as AppNotification["procurementRequest"])
      : null;

  return {
    id,
    userId,
    type: type as NotificationType,
    title,
    message,
    ticketId: readString(row.ticketId),
    leaveRequestId: readString(row.leaveRequestId),
    taskId: readString(row.taskId),
    interDeptRequestId: readString(row.interDeptRequestId),
    procurementRequestId: readString(row.procurementRequestId),
    assetDocumentId: readString(row.assetDocumentId),
    assetId: readString(row.assetId),
    policyDocumentId: readString(row.policyDocumentId),
    onboardingCandidateId: readString(row.onboardingCandidateId),
    staffRequestId: readString(row.staffRequestId),
    resignationRequestId: readString(row.resignationRequestId),
    isRead: row.isRead,
    createdAt,
    ticket,
    procurementRequest,
  };
}

function prependNotification(current: NotificationList, item: AppNotification): NotificationList {
  if (current.items.some((existing) => existing.id === item.id)) return current;
  return {
    items: [item, ...current.items].slice(0, 50),
    unreadCount: current.unreadCount + (item.isRead ? 0 : 1),
    readCount: current.readCount,
  };
}

/**
 * Follows the dashboard switcher identity. Socket.IO reconnects on its own
 * and joins `user:{id}` again. The 10s notification poll stays as fallback.
 */
export function useNotificationSocket(userId: string | null) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId) return;

    let socket: Socket;
    try {
      socket = io(`${API_ORIGIN}/notifications`, {
        transports: ["websocket", "polling"],
        closeOnBeforeunload: false,
        auth: {
          actorUserId: userId,
          ...(process.env.NEXT_PUBLIC_INTERNAL_API_SECRET?.trim()
            ? { apiSecret: process.env.NEXT_PUBLIC_INTERNAL_API_SECRET.trim() }
            : {}),
        },
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 8000,
      });
    } catch {
      return;
    }

    let connectedOnce = false;
    let suspendedForBfcache = false;

    const join = () => {
      if (suspendedForBfcache) return;
      socket.emit("join", { userId });
      // Sync any notifications missed while socket was disconnected.
      if (connectedOnce) {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.byUser(userId) });
      }
      connectedOnce = true;
    };

    // Close the WebSocket cleanly before the browser snapshots the page into
    // Back-Forward Cache (bfcache) or freezes the tab, preventing Chromium's
    // "WebSocket connection failed: Page entered Back-Forward Cache" error.
    const suspendSocket = () => {
      if (suspendedForBfcache) return;
      suspendedForBfcache = true;
      socket.io.reconnection(false);
      socket.disconnect();
    };

    const resumeSocket = () => {
      if (!suspendedForBfcache) return;
      suspendedForBfcache = false;
      socket.io.reconnection(true);
      if (!socket.connected) {
        socket.connect();
      }
      void queryClient.invalidateQueries({ queryKey: notificationKeys.byUser(userId) });
    };

    const onPageHide = () => {
      suspendSocket();
    };

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted || suspendedForBfcache) {
        resumeSocket();
      }
    };

    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("freeze", suspendSocket);
    document.addEventListener("resume", resumeSocket);

    const onCreated = (payload: unknown) => {
      try {
        const item = toNotification(payload);
        if (!item || item.userId !== userId) return;
        const hadCache = Boolean(
          queryClient.getQueryData<NotificationList>(notificationKeys.byUser(userId)),
        );
        queryClient.setQueryData<NotificationList>(notificationKeys.byUser(userId), (current) =>
          current ? prependNotification(current, item) : current,
        );
        toast(item.title, { id: item.id, description: item.message });
        if (!hadCache) {
          void queryClient.invalidateQueries({ queryKey: notificationKeys.byUser(userId) });
        }
        // Refresh only the module affected by this live notification (replaces aggressive polling)
        if (
          item.staffRequestId ||
          item.resignationRequestId ||
          item.type.startsWith("STAFF_REQUEST_") ||
          item.type.startsWith("RESIGNATION_") ||
          item.type.startsWith("HR_MEETING_")
        ) {
          void queryClient.invalidateQueries({ queryKey: ["staff-requests"] });
          if (item.resignationRequestId || item.type.startsWith("RESIGNATION_")) {
            void queryClient.invalidateQueries({ queryKey: ["assets"] });
          }
        } else if (item.type.startsWith("BOOKING_")) {
          void queryClient.invalidateQueries({ queryKey: ["bookings"] });
        } else if (item.taskId || item.type.startsWith("TASK_")) {
          void queryClient.invalidateQueries({ queryKey: ["tasks"] });
        } else if (item.interDeptRequestId || item.type.startsWith("INTER_DEPT_")) {
          void queryClient.invalidateQueries({ queryKey: ["inter-dept-requests"] });
        } else if (item.procurementRequestId || item.type.startsWith("PROCUREMENT_")) {
          void queryClient.invalidateQueries({ queryKey: ["assets", "procurement"] });
        } else if (item.policyDocumentId || item.type.startsWith("POLICY_")) {
          void queryClient.invalidateQueries({ queryKey: ["policies"] });
        } else if (item.onboardingCandidateId || item.type.startsWith("ONBOARDING_")) {
          void queryClient.invalidateQueries({ queryKey: ["onboarding"] });
        } else if (
          item.type.startsWith("OFF_DAY_WORK_") ||
          item.type.startsWith("ATTENDANCE_")
        ) {
          void queryClient.invalidateQueries({ queryKey: ["attendance"] });
        } else if (item.assetId || item.assetDocumentId || item.type.startsWith("ASSET_")) {
          void queryClient.invalidateQueries({ queryKey: ["assets"] });
        } else if (item.type.startsWith("LIBRARY_")) {
          void queryClient.invalidateQueries({ queryKey: ["library"] });
        } else if (item.type.startsWith("ANNUAL_LEAVE_")) {
          void queryClient.invalidateQueries({ queryKey: ["annual-leave-submissions"] });
          void queryClient.invalidateQueries({ queryKey: ["leave"] });
          void queryClient.invalidateQueries({ queryKey: ["attendance"] });
        } else if (
          item.type === "COMP_OFF_GRANTED" ||
          item.type === "LEAVE_CANCELLED"
        ) {
          void queryClient.invalidateQueries({ queryKey: ["leave"] });
        } else if (item.type === "LETTER_UPLOADED") {
          void queryClient.invalidateQueries({ queryKey: ["letters"] });
        } else if (item.type === "SALARY_SLIP_UPLOADED") {
          void queryClient.invalidateQueries({ queryKey: ["salary-slips"] });
        }
      } catch {
        // Fallback polling / refetch on mount still refreshes the bell.
      }
    };

    socket.on("connect", join);
    socket.on("notification.created", onCreated);
    const unbindTickets = bindTicketRealtime(socket, queryClient, userId);
    const unbindLeave = bindLeaveRealtime(socket, queryClient, userId);

    return () => {
      suspendedForBfcache = true;
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("freeze", suspendSocket);
      document.removeEventListener("resume", resumeSocket);
      socket.off("connect", join);
      socket.off("notification.created", onCreated);
      unbindTickets();
      unbindLeave();
      socket.io.reconnection(false);
      socket.disconnect();
    };
  }, [queryClient, userId]);
}
