import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createCampusNews,
  deleteCampusNews,
  fetchCampusNews,
  updateCampusNews,
  type NewsWritePayload,
} from "@/lib/news";
import type { Role } from "@/lib/users";

export const newsKeys = {
  all: ["campus-news"] as const,
  list: (page: number, limit: number) =>
    [...newsKeys.all, "list", page, limit] as const,
};

export function useCampusNews(page: number, limit = 6) {
  return useQuery({
    queryKey: newsKeys.list(page, limit),
    queryFn: () => fetchCampusNews(page, limit),
    staleTime: 30_000,
  });
}

export function useCreateCampusNews() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: NewsWritePayload) => createCampusNews(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: newsKeys.all });
      toast.success("News published");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not publish news");
    },
  });
}

export function useUpdateCampusNews() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Partial<NewsWritePayload> & { actorUserId: string; actorRole: Role };
    }) => updateCampusNews(id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: newsKeys.all });
      toast.success("News updated");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update news");
    },
  });
}

export function useDeleteCampusNews() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      actorUserId,
      actorRole,
    }: {
      id: string;
      actorUserId: string;
      actorRole: Role;
    }) => deleteCampusNews(id, actorUserId, actorRole),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: newsKeys.all });
      toast.success("News removed");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not remove news");
    },
  });
}
