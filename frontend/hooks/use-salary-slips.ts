import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createSalarySlip,
  deleteSalarySlip,
  fetchSalarySlips,
  type CreateSalarySlipPayload,
  type SalarySlip,
} from "@/lib/salary-slips";
import type { Role } from "@/lib/users";

export const salarySlipKeys = {
  all: ["salary-slips"] as const,
  byUser: (userId: string) => ["salary-slips", "user", userId] as const,
};

export function useSalarySlips(
  userId: string | null,
  actor: { id: string; role: Role } | null,
) {
  return useQuery({
    queryKey: [...salarySlipKeys.byUser(userId ?? ""), actor?.id ?? ""],
    queryFn: () => fetchSalarySlips(userId!, actor!.id, actor!.role),
    enabled: Boolean(userId && actor?.id),
  });
}

export function useUploadSalarySlip(userId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateSalarySlipPayload) => createSalarySlip(payload),
    onSuccess: (result) => {
      if (userId) {
        void queryClient.invalidateQueries({ queryKey: salarySlipKeys.byUser(userId) });
      }
      toast.success(result.replaced ? "Salary slip replaced" : "Salary slip uploaded");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not upload salary slip");
    },
  });
}

export function useDeleteSalarySlip(userId: string | null) {
  const queryClient = useQueryClient();
  const queryKey = salarySlipKeys.byUser(userId ?? "");

  return useMutation({
    mutationFn: ({
      id,
      actorUserId,
      actorRole,
    }: {
      id: string;
      actorUserId: string;
      actorRole: Role;
    }) => deleteSalarySlip(id, actorUserId, actorRole),
    onMutate: async ({ id }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueriesData<SalarySlip[]>({ queryKey });
      queryClient.setQueriesData<SalarySlip[]>({ queryKey }, (current) =>
        (current ?? []).filter((slip) => slip.id !== id),
      );
      return { previous };
    },
    onSuccess: () => {
      toast.success("Salary slip removed");
    },
    onError: (error, _variables, context) => {
      for (const [key, data] of context?.previous ?? []) {
        queryClient.setQueryData(key, data);
      }
      toast.error(error instanceof Error ? error.message : "Could not remove salary slip");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}
