"use client";

import type { QueryClient } from "@tanstack/react-query";
import type { Socket } from "socket.io-client";
import { leaveKeys } from "@/hooks/use-leave";
import type { LeaveRequest, LeaveStatus, PendingLeavesResponse } from "@/lib/leave";

type LeaveLivePayload = {
  leaveRequestId: string;
  userId: string;
  supervisorId: string | null;
  status: LeaveStatus;
  type: string;
  startDate: string;
  endDate: string;
};

const STATUSES = new Set<LeaveStatus>([
  "PENDING_SUPERVISOR",
  "PENDING_HOD",
  "PENDING_HR",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
]);

function isPayload(value: unknown): value is LeaveLivePayload {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<LeaveLivePayload>;
  return (
    typeof row.leaveRequestId === "string" &&
    typeof row.userId === "string" &&
    typeof row.status === "string" &&
    STATUSES.has(row.status as LeaveStatus)
  );
}

function patchLeaveViews(queryClient: QueryClient, payload: LeaveLivePayload) {
  queryClient.setQueriesData<LeaveRequest>(
    {
      predicate: (query) =>
        query.queryKey[0] === "leave" &&
        query.queryKey[1] === "detail" &&
        query.queryKey[2] === payload.leaveRequestId,
    },
    (current) => (current ? { ...current, status: payload.status } : current),
  );

  queryClient.setQueriesData<LeaveRequest[]>({ queryKey: ["leave", "mine"] }, (current) => {
    if (!Array.isArray(current)) return current;
    return current.map((row) =>
      row.id === payload.leaveRequestId ? { ...row, status: payload.status } : row,
    );
  });

  queryClient.setQueriesData<PendingLeavesResponse>({ queryKey: ["leave", "pending-hod"] }, (current) => {
    if (!current?.items) return current;
    if (
      payload.status !== "PENDING_SUPERVISOR" &&
      payload.status !== "PENDING_HOD"
    ) {
      return { ...current, items: current.items.filter((row) => row.id !== payload.leaveRequestId) };
    }
    return current;
  });
}

function refreshLeave(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: leaveKeys.all });
  void queryClient.invalidateQueries({ queryKey: ["annual-leave-submissions"] });
  void queryClient.invalidateQueries({ queryKey: ["attendance"] });
}

/**
 * HOD pending list, My Leaves, and the open progress bar follow these events.
 * The leave polls stay as a fallback. Returns the unsubscribe function.
 */
export function bindLeaveRealtime(socket: Socket, queryClient: QueryClient, userId: string) {
  const onLeave = (payload: unknown) => {
    try {
      if (!isPayload(payload)) {
        refreshLeave(queryClient);
        return;
      }
      if (payload.userId === userId || payload.supervisorId === userId) {
        patchLeaveViews(queryClient, payload);
      }
      refreshLeave(queryClient);
    } catch {
      refreshLeave(queryClient);
    }
  };

  socket.on("leave.created", onLeave);
  socket.on("leave.approved", onLeave);
  socket.on("leave.rejected", onLeave);
  socket.on("leave.cancelled", onLeave);

  return () => {
    socket.off("leave.created", onLeave);
    socket.off("leave.approved", onLeave);
    socket.off("leave.rejected", onLeave);
    socket.off("leave.cancelled", onLeave);
  };
}
