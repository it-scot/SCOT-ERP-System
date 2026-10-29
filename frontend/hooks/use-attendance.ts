import { useQuery } from "@tanstack/react-query";
import { fetchAttendance } from "@/lib/attendance";

export const attendanceKeys = {
  all: ["attendance"] as const,
  month: (userId: string, year: number, month: number) =>
    ["attendance", userId, year, month] as const,
};

export function useAttendance(userId: string | null, year: number, month: number) {
  return useQuery({
    queryKey: attendanceKeys.month(userId ?? "", year, month),
    queryFn: () => fetchAttendance(userId!, year, month),
    enabled: Boolean(userId),
  });
}
