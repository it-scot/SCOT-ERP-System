import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { userKeys } from "@/hooks/use-users";
import type { StaffType } from "@/lib/users";
import {
  createShift,
  fetchShifts,
  updateShift,
  type ShiftUpdatePayload,
  type ShiftWritePayload,
  type ShiftStaffType,
} from "@/lib/shifts";

export const shiftKeys = {
  all: ["shifts"] as const,
  list: (params?: {
    forStaffType?: StaffType;
    activeOnly?: boolean;
    staffType?: ShiftStaffType;
  }) => [...shiftKeys.all, "list", params ?? {}] as const,
};

export function useShifts(params?: {
  forStaffType?: StaffType;
  activeOnly?: boolean;
  staffType?: ShiftStaffType;
  enabled?: boolean;
}) {
  const { enabled = true, ...filters } = params ?? {};
  return useQuery({
    queryKey: shiftKeys.list(filters),
    queryFn: () => fetchShifts(filters),
    enabled,
    staleTime: 30_000,
  });
}

export function useCreateShift() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ShiftWritePayload) => createShift(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: shiftKeys.all });
      toast.success("Shift created");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not create shift");
    },
  });
}

export function useUpdateShift() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ShiftUpdatePayload }) =>
      updateShift(id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: shiftKeys.all });
      // Assignees' work schedules + dashboard shift cards refresh from user detail.
      await queryClient.invalidateQueries({ queryKey: userKeys.all });
      toast.success("Shift updated");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update shift");
    },
  });
}
