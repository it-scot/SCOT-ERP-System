import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  addLinkedFacilities,
  cancelBooking,
  createBooking,
  createBuilding,
  createClassroom,
  deleteBuilding,
  deleteClassroom,
  fetchAllBookings,
  fetchBookingsInRange,
  fetchBookingsOnDate,
  fetchBuildings,
  fetchPublicBookings,
  fetchClassrooms,
  fetchFacilities,
  fetchMyBookings,
  saveFacilityLink,
  updateBuilding,
  updateClassroom,
  type AddLinkedFacilitiesPayload,
  type AllBookingsQuery,
  type PublicBookingsQuery,
  type BookingRecord,
  type BookingType,
  type CancelBookingPayload,
  type CreateBookingPayload,
  type SaveClassroomPayload,
} from "@/lib/bookings";
import type { Role } from "@/lib/users";

export const bookingKeys = {
  all: ["bookings"] as const,
  classrooms: ["bookings", "classrooms"] as const,
  buildings: ["bookings", "buildings"] as const,
  facilities: ["bookings", "facilities"] as const,
  mine: (userId: string) => ["bookings", "mine", userId] as const,
  day: (date: string, type: BookingType) => ["bookings", "day", date, type] as const,
  range: (from: string, to: string, type: BookingType) =>
    ["bookings", "range", from, to, type] as const,
};

export function useClassrooms() {
  return useQuery({
    queryKey: bookingKeys.classrooms,
    queryFn: fetchClassrooms,
    staleTime: 60_000,
  });
}

export function useBuildings() {
  return useQuery({
    queryKey: bookingKeys.buildings,
    queryFn: fetchBuildings,
    staleTime: 60_000,
  });
}

export function useFacilities() {
  return useQuery({
    queryKey: bookingKeys.facilities,
    queryFn: fetchFacilities,
    staleTime: 60_000,
  });
}

export function useMyBookings(userId: string | null) {
  return useQuery({
    queryKey: bookingKeys.mine(userId ?? ""),
    queryFn: () => fetchMyBookings(userId!),
    enabled: Boolean(userId),
  });
}

export function useDayBookings(date: string, type: BookingType) {
  return useQuery({
    queryKey: bookingKeys.day(date, type),
    queryFn: () => fetchBookingsOnDate(date, type),
  });
}

/** Confirmed bookings for a month (or short range). Used by the Bookings month calendar. */
export function useRangeBookings(
  from: string,
  to: string,
  type: BookingType,
  enabled = true,
) {
  return useQuery({
    queryKey: bookingKeys.range(from, to, type),
    queryFn: () => fetchBookingsInRange(from, to, type),
    enabled,
    staleTime: 30_000,
  });
}

/** Admin & Logistics all-bookings list. Keeps the previous page on screen while the next one loads. */
export function useAllBookings(query: AllBookingsQuery, enabled = true) {
  return useQuery({
    queryKey: ["bookings", "list", query] as const,
    queryFn: () => fetchAllBookings(query),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

/** Public schedule. Refreshes every minute so a lobby screen stays current. */
export function usePublicBookings(query: PublicBookingsQuery) {
  return useQuery({
    queryKey: ["bookings", "public", query] as const,
    queryFn: () => fetchPublicBookings(query),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function useSaveClassroom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string | null; payload: SaveClassroomPayload }) =>
      input.id ? updateClassroom(input.id, input.payload) : createClassroom(input.payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: bookingKeys.classrooms });
      void queryClient.invalidateQueries({ queryKey: bookingKeys.buildings });
    },
  });
}

export function useDeleteClassroom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; actorRole: Role }) =>
      deleteClassroom(input.id, input.actorRole),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: bookingKeys.classrooms });
    },
  });
}

export function useCreateBuilding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { actorRole: Role; name: string }) => createBuilding(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: bookingKeys.buildings });
    },
  });
}

export function useUpdateBuilding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; actorRole: Role; name: string }) =>
      updateBuilding(input.id, { actorRole: input.actorRole, name: input.name }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: bookingKeys.buildings });
      void queryClient.invalidateQueries({ queryKey: bookingKeys.classrooms });
      void queryClient.invalidateQueries({ queryKey: bookingKeys.all });
    },
  });
}

export function useDeleteBuilding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; actorRole: Role }) =>
      deleteBuilding(input.id, input.actorRole),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: bookingKeys.buildings });
    },
  });
}

export function useSaveFacilityLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; payload: Parameters<typeof saveFacilityLink>[1] }) =>
      saveFacilityLink(input.id, input.payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: bookingKeys.facilities });
    },
  });
}

export function useAddLinkedFacilities() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { classroomBookingId: string; payload: AddLinkedFacilitiesPayload }) =>
      addLinkedFacilities(input.classroomBookingId, input.payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: bookingKeys.all });
    },
  });
}

export function useCreateBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateBookingPayload) => createBooking(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: bookingKeys.all });
    },
  });
}

export function useCancelBooking(userId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; payload: CancelBookingPayload }) =>
      cancelBooking(input.id, input.payload),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: bookingKeys.all });
      const previous = queryClient.getQueriesData<BookingRecord[]>({
        queryKey: bookingKeys.all,
      });
      const patch = (rows: BookingRecord[] | undefined) =>
        rows?.map((row) => {
          const cancelThis = row.id === input.id || row.linkedClassroomBookingId === input.id;
          const linkedFacilities = row.linkedFacilities?.map((facility) =>
            cancelThis || facility.id === input.id
              ? { ...facility, status: "CANCELLED" as const }
              : facility,
          );
          if (!cancelThis) return { ...row, linkedFacilities };
          return {
            ...row,
            status: "CANCELLED" as const,
            cancelledReason: input.payload.cancelledReason,
            linkedFacilities,
          };
        });
      if (userId) {
        queryClient.setQueryData<BookingRecord[]>(bookingKeys.mine(userId), patch);
      }
      queryClient.setQueriesData<BookingRecord[]>({ queryKey: ["bookings", "day"] }, (rows) => {
        if (!rows) return rows;
        return patch(rows)?.filter((row) => row.status !== "CANCELLED");
      });
      queryClient.setQueriesData<BookingRecord[]>({ queryKey: ["bookings", "range"] }, (rows) => {
        if (!rows) return rows;
        return patch(rows)?.filter((row) => row.status !== "CANCELLED");
      });
      return { previous };
    },
    onError: (error, _input, context) => {
      for (const [key, data] of context?.previous ?? []) {
        queryClient.setQueryData(key, data);
      }
      toast.error(error instanceof Error ? error.message : "Could not cancel the booking");
    },
    onSuccess: () => {
      toast.success("Booking cancelled");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: bookingKeys.all });
    },
  });
}
