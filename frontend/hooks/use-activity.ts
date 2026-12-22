import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchActivityRecap,
  fetchActivityYear,
  recordActivityVisit,
} from "@/lib/activity";

export const activityKeys = {
  all: ["activity"] as const,
  year: (userId: string, year: number) =>
    [...activityKeys.all, "year", userId, year] as const,
  recap: (userId: string, year: number) =>
    [...activityKeys.all, "recap", userId, year] as const,
};

export function useActivityYear(userId: string | null, year: number) {
  return useQuery({
    queryKey: activityKeys.year(userId ?? "", year),
    queryFn: () => fetchActivityYear(userId!, year),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
}

export function useActivityRecap(
  userId: string | null,
  year: number,
  enabled: boolean,
) {
  return useQuery({
    queryKey: activityKeys.recap(userId ?? "", year),
    queryFn: () => fetchActivityRecap(userId!, year),
    enabled: Boolean(userId) && enabled,
    staleTime: 60_000,
  });
}

export function useRecordActivityVisit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (actorUserId: string) => recordActivityVisit(actorUserId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: activityKeys.all });
    },
  });
}
