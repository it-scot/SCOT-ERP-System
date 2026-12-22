import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createOffDayWork,
  decideOffDayWork,
  fetchAttendance,
  fetchAttendanceRegister,
  fetchCoworkerAttendance,
  fetchAttendanceToday,
  fetchCampusTodayAttendance,
  fetchOffDayWork,
  raiseAttendanceConcern,
  submitAttendanceNote,
  type AttendanceConcernKind,
} from "@/lib/attendance";
import type { Role } from "@/lib/users";

export const attendanceKeys = {
  all: ["attendance"] as const,
  month: (userId: string, year: number, month: number) =>
    ["attendance", userId, year, month] as const,
  register: (year: number, month: number, departmentId?: string, userId?: string) =>
    ["attendance", "register", year, month, departmentId ?? "all", userId ?? "all"] as const,
  coworkers: (actorUserId: string, year: number, month: number) =>
    ["attendance", "coworkers", actorUserId, year, month] as const,
  today: (userId: string) => ["attendance", "today", userId] as const,
  campusToday: () => ["attendance", "campus-today"] as const,
  offDayWork: (actorUserId: string, actorRole: string) =>
    ["attendance", "off-day-work", actorUserId, actorRole] as const,
};

export function useAttendance(userId: string | null, year: number, month: number) {
  return useQuery({
    queryKey: attendanceKeys.month(userId ?? "", year, month),
    queryFn: () => fetchAttendance(userId!, year, month),
    enabled: Boolean(userId),
    refetchInterval: 30_000,
    staleTime: 15_000,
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
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}

export function useCoworkerAttendance(
  actorUserId: string | null,
  actorRole: Role | null,
  year: number,
  month: number,
  enabled = true,
) {
  return useQuery({
    queryKey: attendanceKeys.coworkers(actorUserId ?? "", year, month),
    queryFn: () =>
      fetchCoworkerAttendance({
        actorUserId: actorUserId!,
        actorRole: actorRole!,
        year,
        month,
      }),
    enabled: enabled && Boolean(actorUserId && actorRole),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}

export function useAttendanceToday(userId: string | null) {
  return useQuery({
    queryKey: attendanceKeys.today(userId ?? ""),
    queryFn: () => fetchAttendanceToday(userId!),
    enabled: Boolean(userId),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}

export function useCampusTodayAttendance(enabled = true) {
  return useQuery({
    queryKey: attendanceKeys.campusToday(),
    queryFn: () => fetchCampusTodayAttendance(),
    enabled,
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}

export function useOffDayWork(actorUserId: string | null, actorRole: Role | null) {
  return useQuery({
    queryKey: attendanceKeys.offDayWork(actorUserId ?? "", actorRole ?? ""),
    queryFn: () => fetchOffDayWork(actorUserId!, actorRole!),
    enabled: Boolean(actorUserId && actorRole),
  });
}

function invalidateAttendance(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ["attendance"] });
  void queryClient.invalidateQueries({ queryKey: ["notifications"] });
}

export function useCreateOffDayWork() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createOffDayWork,
    onSuccess: () => {
      invalidateAttendance(queryClient);
      toast.success("Off-day work request sent");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Could not send off-day work request");
    },
  });
}

export function useDecideOffDayWork() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      action,
      payload,
    }: {
      id: string;
      action: "approve" | "reject";
      payload: { actorUserId: string; actorRole: Role; decisionNote?: string };
    }) => decideOffDayWork(id, action, payload),
    onSuccess: (_data, vars) => {
      invalidateAttendance(queryClient);
      toast.success(vars.action === "approve" ? "Off-day work approved" : "Off-day work rejected");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Could not update off-day work request");
    },
  });
}

export function useRaiseAttendanceConcern() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: raiseAttendanceConcern,
    onSuccess: () => {
      invalidateAttendance(queryClient);
      toast.success("Reason requested");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Could not request a reason");
    },
  });
}

export function useSubmitAttendanceNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: { actorUserId: string; actorRole: Role; employeeNote: string };
    }) => submitAttendanceNote(id, payload),
    onSuccess: () => {
      invalidateAttendance(queryClient);
      toast.success("Note submitted");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Could not submit note");
    },
  });
}

export type { AttendanceConcernKind };
