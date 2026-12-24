import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createDesignation, fetchDesignations } from "@/lib/designations";
import type { Role } from "@/lib/users";

export const designationKeys = {
  all: ["designations"] as const,
};

export function useDesignations(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: designationKeys.all,
    queryFn: fetchDesignations,
    enabled: options?.enabled ?? true,
  });
}

export function useCreateDesignation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ name, actorRole }: { name: string; actorRole: Role }) =>
      createDesignation(name, actorRole),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: designationKeys.all });
      toast.success("Designation added");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not add designation");
    },
  });
}
