import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  clearReadNotifications,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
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
    refetchInterval: 10_000,
  });
}

export function useMarkNotificationRead(userId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id, userId!),
    onSuccess: () => {
      if (userId) {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.byUser(userId) });
      }
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update notification");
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
