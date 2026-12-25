import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createManagedHoliday,
  createManagedHolidaysBulk,
  deleteManagedHoliday,
  fetchManagedHolidays,
  syncSriLankaHolidays,
  updateManagedHoliday,
  type ManagedHolidayBulkPayload,
  type ManagedHolidayUpdatePayload,
  type ManagedHolidayWritePayload,
} from "@/lib/managed-holidays";

export const managedHolidayKeys = {
  all: ["managed-holidays"] as const,
  list: (params?: { from?: string; to?: string }) =>
    [...managedHolidayKeys.all, "list", params ?? {}] as const,
};

export function useManagedHolidays(params?: {
  from?: string;
  to?: string;
  enabled?: boolean;
}) {
  const { enabled = true, ...filters } = params ?? {};
  return useQuery({
    queryKey: managedHolidayKeys.list(filters),
    queryFn: () => fetchManagedHolidays(filters),
    enabled,
    staleTime: 30_000,
  });
}

export function useCreateManagedHoliday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ManagedHolidayWritePayload) => createManagedHoliday(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: managedHolidayKeys.all });
      toast.success("Holiday added");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not add holiday");
    },
  });
}

export function useCreateManagedHolidaysBulk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ManagedHolidayBulkPayload) => createManagedHolidaysBulk(payload),
    onSuccess: async (rows) => {
      await queryClient.invalidateQueries({ queryKey: managedHolidayKeys.all });
      toast.success(rows.length === 1 ? "Holiday added" : `${rows.length} holidays added`);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not add holidays");
    },
  });
}

export function useUpdateManagedHoliday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ManagedHolidayUpdatePayload }) =>
      updateManagedHoliday(id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: managedHolidayKeys.all });
      toast.success("Holiday updated");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update holiday");
    },
  });
}

export function useDeleteManagedHoliday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      actorRole,
      actorUserId,
    }: {
      id: string;
      actorRole: "HR" | "DI";
      actorUserId: string;
    }) => deleteManagedHoliday(id, { actorRole, actorUserId }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: managedHolidayKeys.all });
      toast.success("Holiday deleted");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not delete holiday");
    },
  });
}

export function useSyncSriLankaHolidays() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: syncSriLankaHolidays,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: managedHolidayKeys.all });
    },
  });
}
