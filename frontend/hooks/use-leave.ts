import { useQuery } from "@tanstack/react-query";
import { fetchLeaveBalances, fetchLeaveOverview } from "@/lib/leave";

export const leaveKeys = {
  all: ["leave"] as const,
  balances: (userId: string, year: number) => ["leave", "balances", userId, year] as const,
  overview: (year: number) => ["leave", "overview", year] as const,
};

export function useLeaveBalances(userId: string | null, year: number) {
  return useQuery({
    queryKey: leaveKeys.balances(userId ?? "", year),
    queryFn: () => fetchLeaveBalances(userId!, year),
    enabled: Boolean(userId),
  });
}

export function useLeaveOverview(year: number, enabled = true) {
  return useQuery({
    queryKey: leaveKeys.overview(year),
    queryFn: () => fetchLeaveOverview(year),
    enabled,
  });
}
