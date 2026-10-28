import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createLetter,
  deleteLetter,
  fetchLetters,
  type CreateLetterPayload,
  type StaffLetter,
} from "@/lib/letters";
import type { Role } from "@/lib/users";

export const letterKeys = {
  all: ["letters"] as const,
  byUser: (userId: string) => ["letters", "user", userId] as const,
};

export function useLetters(userId: string | null) {
  return useQuery({
    queryKey: letterKeys.byUser(userId ?? ""),
    queryFn: () => fetchLetters(userId!),
    enabled: Boolean(userId),
  });
}

export function useCreateLetter(userId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateLetterPayload) => createLetter(payload),
    onSuccess: () => {
      if (userId) {
        void queryClient.invalidateQueries({ queryKey: letterKeys.byUser(userId) });
      }
      toast.success("Letter uploaded");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not upload letter");
    },
  });
}

export function useDeleteLetter(userId: string | null) {
  const queryClient = useQueryClient();
  const queryKey = letterKeys.byUser(userId ?? "");

  return useMutation({
    mutationFn: ({ id, actorRole }: { id: string; actorRole: Role }) =>
      deleteLetter(id, actorRole),
    onMutate: async ({ id }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<StaffLetter[]>(queryKey);
      queryClient.setQueryData<StaffLetter[]>(queryKey, (current) =>
        (current ?? []).filter((letter) => letter.id !== id),
      );
      return { previous };
    },
    onSuccess: () => {
      toast.success("Letter deleted");
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
      toast.error(error instanceof Error ? error.message : "Could not delete letter");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}