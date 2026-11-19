import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import type { DashboardView } from "@/lib/dashboard-view";
import { notificationKeys } from "@/hooks/use-notifications";
import {
  cancelBooking,
  createBooking,
  createRoom,
  deleteRoom,
  fetchAllBookings,
  fetchCalendarBookings,
  fetchClassroomActivityLogs,
  fetchClassroomUtilization,
  fetchDepartmentBookings,
  fetchMyBookings,
  fetchRooms,
  fetchTimelineBookings,
  fetchWeekendBookings,
  updateRoom,
  type BookingFilters,
  type CancelBookingPayload,
  type ClassroomActivityLogFilters,
  type ClassroomCalendarScope,
  type CreateBookingPayload,
  type CreateRoomPayload,
  type UpdateRoomPayload,
} from "@/lib/classroom";

export const classroomKeys = {
  all: ["classroom"] as const,
  rooms: (includeInactive: boolean) =>
    ["classroom", "rooms", includeInactive] as const,
  mine: (userId: string, filters?: BookingFilters) =>
    ["classroom", "mine", userId, filters ?? {}] as const,
  department: (hodUserId: string, filters?: BookingFilters) =>
    ["classroom", "department", hodUserId, filters ?? {}] as const,
  allBookings: (actorUserId: string, filters?: BookingFilters) =>
    ["classroom", "all", actorUserId, filters ?? {}] as const,
  calendar: (
    actorUserId: string,
    year: number,
    month: number,
    scope?: string,
    roomId?: string,
    departmentId?: string,
  ) =>
    [
      "classroom",
      "calendar",
      actorUserId,
      year,
      month,
      scope ?? "ALL",
      roomId,
      departmentId,
    ] as const,
  weekend: (actorUserId: string) =>
    ["classroom", "weekend", actorUserId] as const,
  timeline: (actorUserId: string, date: string, departmentId?: string) =>
    ["classroom", "timeline", actorUserId, date, departmentId ?? ""] as const,
  activityLogs: (
    actorUserId: string,
    filters: ClassroomActivityLogFilters,
  ) => ["classroom", "activity-logs", actorUserId, filters] as const,
  utilization: (actorUserId: string, from: string, to: string) =>
    ["classroom", "utilization", actorUserId, from, to] as const,
};

function toastErr(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    const isConflict =
      error.status === 409 ||
      /room conflict/i.test(error.message);
    toast.error(error.message || (isConflict ? "Room conflict" : fallback));
    return;
  }
  toast.error(fallback);
}

async function invalidateClassroom(qc: ReturnType<typeof useQueryClient>) {
  await qc.invalidateQueries({ queryKey: classroomKeys.all, refetchType: "all" });
  await qc.invalidateQueries({ queryKey: notificationKeys.all, refetchType: "all" });
}

export function useClassroomRooms(includeInactive = false) {
  return useQuery({
    queryKey: classroomKeys.rooms(includeInactive),
    queryFn: () => fetchRooms(includeInactive),
    staleTime: 30_000,
  });
}

export function useMyClassroomBookings(
  userId: string | null,
  filters?: BookingFilters,
) {
  return useQuery({
    queryKey: classroomKeys.mine(userId ?? "", filters),
    queryFn: () => fetchMyBookings(userId!, filters),
    enabled: Boolean(userId),
    staleTime: 0,
  });
}

export function useDepartmentClassroomBookings(
  hodUserId: string | null,
  filters?: BookingFilters,
) {
  return useQuery({
    queryKey: classroomKeys.department(hodUserId ?? "", filters),
    queryFn: () => fetchDepartmentBookings(hodUserId!, filters),
    enabled: Boolean(hodUserId),
    staleTime: 0,
  });
}

export function useAllClassroomBookings(
  actorUserId: string | null,
  actorRole: DashboardView | null,
  filters?: BookingFilters,
  enabled = true,
) {
  return useQuery({
    queryKey: classroomKeys.allBookings(actorUserId ?? "", filters),
    queryFn: () => fetchAllBookings(actorUserId!, actorRole!, filters),
    enabled: Boolean(actorUserId && actorRole && enabled),
    staleTime: 0,
  });
}

export function useClassroomCalendar(
  actorUserId: string | null,
  actorRole: DashboardView | null,
  year: number,
  month: number,
  scope: ClassroomCalendarScope = "ALL",
  roomId?: string,
  departmentId?: string,
  enabled = true,
) {
  return useQuery({
    queryKey: classroomKeys.calendar(
      actorUserId ?? "",
      year,
      month,
      scope,
      roomId,
      departmentId,
    ),
    queryFn: () =>
      fetchCalendarBookings({
        actorUserId: actorUserId!,
        actorRole: actorRole!,
        year,
        month,
        scope,
        roomId,
        departmentId,
      }),
    enabled: Boolean(actorUserId && actorRole && enabled),
    staleTime: 0,
  });
}

export function useWeekendClassroomBookings(
  actorUserId: string | null,
  actorRole: DashboardView | null,
  enabled = true,
) {
  return useQuery({
    queryKey: classroomKeys.weekend(actorUserId ?? ""),
    queryFn: () => fetchWeekendBookings(actorUserId!, actorRole!),
    enabled: Boolean(actorUserId && actorRole && enabled),
    staleTime: 0,
  });
}

export function useClassroomTimeline(
  actorUserId: string | null,
  actorRole: DashboardView | null,
  date: string,
  departmentId?: string,
  enabled = true,
) {
  return useQuery({
    queryKey: classroomKeys.timeline(actorUserId ?? "", date, departmentId),
    queryFn: () =>
      fetchTimelineBookings({
        actorUserId: actorUserId!,
        actorRole: actorRole!,
        date,
        departmentId,
      }),
    enabled: Boolean(actorUserId && actorRole && date && enabled),
    staleTime: 0,
  });
}

export function useCreateRoom() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateRoomPayload) => createRoom(payload),
    onSuccess: async () => {
      toast.success("Room created");
      await invalidateClassroom(qc);
    },
    onError: (e) => toastErr(e, "Could not create room"),
  });
}

export function useUpdateRoom() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateRoomPayload }) =>
      updateRoom(id, payload),
    onSuccess: async () => {
      toast.success("Room updated");
      await invalidateClassroom(qc);
    },
    onError: (e) => toastErr(e, "Could not update room"),
  });
}

export function useDeleteRoom() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      actorUserId,
      actorRole,
    }: {
      id: string;
      actorUserId: string;
      actorRole: DashboardView;
    }) => deleteRoom(id, actorUserId, actorRole),
    onSuccess: async () => {
      toast.success("Room removed");
      await invalidateClassroom(qc);
    },
    onError: (e) => toastErr(e, "Could not delete room"),
  });
}

export function useClassroomActivityLogs(
  actorUserId: string | null,
  actorRole: DashboardView,
  filters: ClassroomActivityLogFilters,
  enabled = true,
) {
  return useQuery({
    queryKey: classroomKeys.activityLogs(actorUserId ?? "", filters),
    queryFn: () =>
      fetchClassroomActivityLogs({
        actorUserId: actorUserId!,
        actorRole,
        filters,
      }),
    enabled: Boolean(actorUserId) && actorRole === "DI" && enabled,
  });
}

export function useCreateBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateBookingPayload) => createBooking(payload),
    onSuccess: async (result) => {
      const count = Array.isArray(result) ? result.length : 1;
      toast.success(
        count > 1
          ? `${count} bookings confirmed`
          : "Classroom booking confirmed",
      );
      await invalidateClassroom(qc);
    },
    onError: (e) => toastErr(e, "Could not create booking"),
  });
}

export function useCancelBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: CancelBookingPayload;
    }) => cancelBooking(id, payload),
    onSuccess: async () => {
      toast.success("Booking cancelled");
      await invalidateClassroom(qc);
    },
    onError: (e) => toastErr(e, "Could not cancel booking"),
  });
}

export function useClassroomUtilization(
  actorUserId: string | null,
  actorRole: DashboardView | null,
  from: string,
  to: string,
  enabled = true,
) {
  return useQuery({
    queryKey: classroomKeys.utilization(actorUserId ?? "", from, to),
    queryFn: () =>
      fetchClassroomUtilization({
        actorUserId: actorUserId!,
        actorRole: actorRole!,
        from,
        to,
      }),
    enabled: Boolean(actorUserId && actorRole && from && to && enabled),
    staleTime: 30_000,
  });
}
