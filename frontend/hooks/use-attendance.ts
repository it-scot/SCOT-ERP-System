import { useQuery } from "@tanstack/react-query";
import { fetchAttendance, fetchAttendanceRegister } from "@/lib/attendance";

export const attendanceKeys = {
  all: ["attendance"] as const,
  month: (userId: string, year: number, month: number) =>
    ["attendance", userId, year, month] as const,
  register: (year: number, month: number, departmentId?: string, userId?: string) =>
    ["attendance", "register", year, month, departmentId ?? "all", userId ?? "all"] as const,
};

export function useAttendance(userId: string | null, year: number, month: number) {
  return useQuery({
    queryKey: attendanceKeys.month(userId ?? "", year, month),
    queryFn: () => fetchAttendance(userId!, year, month),
    enabled: Boolean(userId),
  });
}

export function useAttendanceRegister(
  year: number,
  month: number,
  filters: { departmentId?: string; userId?: string },
  enabled = true,
) {
  return useQuery({
    queryKey: attendanceKeys.register(year, month, filters.departmentId, filters.userId),
    queryFn: () =>
      fetchAttendanceRegister({
        year,
        month,
        departmentId: filters.departmentId,
        userId: filters.userId,
      }),
    enabled,
  });
}
