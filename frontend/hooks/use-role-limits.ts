import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  fetchRoleLimits,
  putRoleLimits,
  type UpdateRoleLimitsPayload,
} from "@/lib/role-limits";

export const roleLimitsKeys = {
  all: ["settings", "role-limits"] as const,
};

export function useRoleLimits() {
  return useQuery({
    queryKey: roleLimitsKeys.all,
    queryFn: fetchRoleLimits,
  });
}

export function useUpdateRoleLimits() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateRoleLimitsPayload) => putRoleLimits(payload),
    onSuccess: (data) => {
      queryClient.setQueryData(roleLimitsKeys.all, data);
      toast.success("Role limits saved");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not save role limits");
    },
  });
}
