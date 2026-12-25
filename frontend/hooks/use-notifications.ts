import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  clearReadNotifications,
  fetchNotifications,
  markAllNotificationsRead,
  markEntityNotificationsRead,
  markNotificationRead,
  type AppNotification,
  type NotificationEntityTarget,
  type NotificationList,
} from "@/lib/notifications";

export const notificationKeys = {
  all: ["notifications"] as const,
  byUser: (userId: string) => ["notifications", userId] as const,
};

export function useNotifications(userId: string | null) {
  return useQuery({
    queryKey: notificationKeys.byUser(userId ?? ""),
    queryFn: () => fetchNotifications(userId!),
    enabled: Boolean(userId),
    // Sync when returning to a sleeping/mobile tab without background polling.
    refetchOnWindowFocus: true,
  });
}

export function useMarkNotificationRead(userId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id, userId!),
    onMutate: async (id) => {
      if (!userId) return { previous: undefined };
      const key = notificationKeys.byUser(userId);
      const previous = queryClient.getQueryData<NotificationList>(key);
      if (previous) {
        const target = previous.items.find((n) => n.id === id);
        if (target && !target.isRead) {
          queryClient.setQueryData<NotificationList>(key, {
            items: previous.items.map((n) =>
              n.id === id ? { ...n, isRead: true } : n,
            ),
            unreadCount: Math.max(0, previous.unreadCount - 1),
            readCount: previous.readCount + 1,
          });
        }
      }
      return { previous };
    },
    onError: (error, _id, context) => {
      if (userId && context?.previous) {
        queryClient.setQueryData(notificationKeys.byUser(userId), context.previous);
      }
      toast.error(error instanceof Error ? error.message : "Could not update notification");
    },
    onSettled: () => {
      if (userId) {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.byUser(userId) });
      }
    },
  });
}

export function useMarkAllNotificationsRead(userId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => markAllNotificationsRead(userId!),
    onSuccess: (data) => {
      if (userId) {
        queryClient.setQueryData(notificationKeys.byUser(userId), data);
      }
      toast.success("All notifications marked as read");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update notifications");
    },
  });
}

export function useClearReadNotifications(userId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => clearReadNotifications(userId!),
    onSuccess: (data) => {
      if (userId) {
        queryClient.setQueryData(notificationKeys.byUser(userId), data);
      }
      toast.success("Cleared read notifications");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not clear notifications");
    },
  });
}

function matchesEntityTarget(
  item: AppNotification,
  target: NotificationEntityTarget,
): boolean {
  if (target.types && target.types.length > 0 && target.types.includes(item.type))
    return true;
  if (target.ticketId && item.ticketId === target.ticketId) return true;
  if (target.leaveRequestId && item.leaveRequestId === target.leaveRequestId) return true;
  if (target.taskId && item.taskId === target.taskId) return true;
  if (target.interDeptRequestId && item.interDeptRequestId === target.interDeptRequestId)
    return true;
  if (
    target.procurementRequestId &&
    item.procurementRequestId === target.procurementRequestId
  )
    return true;
  if (target.assetDocumentId && item.assetDocumentId === target.assetDocumentId)
    return true;
  if (target.assetId && item.assetId === target.assetId) return true;
  if (target.policyDocumentId && item.policyDocumentId === target.policyDocumentId)
    return true;
  if (
    target.onboardingCandidateId &&
    item.onboardingCandidateId === target.onboardingCandidateId
  )
    return true;
  if (target.staffRequestId && item.staffRequestId === target.staffRequestId)
    return true;
  if (
    target.resignationRequestId &&
    item.resignationRequestId === target.resignationRequestId
  )
    return true;
  return false;
}

/**
 * Automatically marks unread notifications linked to an entity as read when
 * that item is opened directly from its page (updating sidebar badges and the
 * notification panel immediately). Fires only if an unread match exists.
 */
export function useAutoReadNotifications(
  userId: string | null | undefined,
  target: NotificationEntityTarget | null,
) {
  const queryClient = useQueryClient();
  const query = useNotifications(userId ?? null);
  const inFlightKey = useRef<string | null>(null);

  const entityKey = target
    ? [
        target.types && target.types.length > 0
          ? `ty:${[...target.types].sort().join(",")}`
          : "",
        target.ticketId ? `t:${target.ticketId}` : "",
        target.leaveRequestId ? `l:${target.leaveRequestId}` : "",
        target.taskId ? `k:${target.taskId}` : "",
        target.interDeptRequestId ? `i:${target.interDeptRequestId}` : "",
        target.procurementRequestId ? `p:${target.procurementRequestId}` : "",
        target.assetDocumentId ? `ad:${target.assetDocumentId}` : "",
        target.assetId ? `a:${target.assetId}` : "",
        target.policyDocumentId ? `po:${target.policyDocumentId}` : "",
        target.onboardingCandidateId ? `o:${target.onboardingCandidateId}` : "",
        target.staffRequestId ? `sr:${target.staffRequestId}` : "",
        target.resignationRequestId ? `rr:${target.resignationRequestId}` : "",
      ]
        .filter(Boolean)
        .join("|")
    : "";

  const unreadIds = (query.data?.items ?? [])
    .filter((item) => !item.isRead && target && matchesEntityTarget(item, target))
    .map((item) => item.id)
    .join(",");

  useEffect(() => {
    if (!userId || !target || !entityKey || !unreadIds) return;
    const key = `${userId}:${entityKey}:${unreadIds}`;
    if (inFlightKey.current === key) return;
    inFlightKey.current = key;

    void markEntityNotificationsRead(userId, target)
      .then((data) => {
        queryClient.setQueryData(notificationKeys.byUser(userId), data);
      })
      .catch(() => {
        if (inFlightKey.current === key) inFlightKey.current = null;
      });
  }, [entityKey, queryClient, target, unreadIds, userId]);
}
