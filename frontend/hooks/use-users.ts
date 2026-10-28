import { useQuery } from "@tanstack/react-query";
import { fetchUser, fetchUsers, type UsersFilters } from "@/lib/users";

export const userKeys = {
  all: ["users"] as const,
  list: (filters?: UsersFilters) => ["users", "list", filters ?? {}] as const,
  detail: (id: string) => ["users", "detail", id] as const,
};

export function useUsers(filters?: UsersFilters) {
  return useQuery({
    queryKey: userKeys.list(filters),
    queryFn: () => fetchUsers(filters),
  });
}

export function useUser(id: string | null) {
  return useQuery({
    queryKey: userKeys.detail(id ?? ""),
    queryFn: () => fetchUser(id!),
    enabled: Boolean(id),
  });
}
