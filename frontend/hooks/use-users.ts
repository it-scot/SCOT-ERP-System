import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { leaveKeys } from "@/hooks/use-leave";
import { bindSwitcherActor } from "@/lib/dashboard-view";
import {
  createUser,
  deleteUser,
  fetchMe,
  fetchNextEmployeeId,
  fetchSystemAdmins,
  fetchUser,
  fetchUsers,
  fetchUsersPage,
  importStaffCsv,
  patchUserProfile,
  reactivateUser,
  updateUser,
  type CreateStaffPayload,
  STATUS_LABELS,
  type EmploymentStatus,
  type InactiveEmploymentStatus,
  type ReactivateEmploymentStatus,
  type Role,
  type StaffWritePayload,
  type UpdateProfilePayload,
  type UserDetail,
  type UsersFilters,
  type UsersPageFilters,
} from "@/lib/users";

export const userKeys = {
  all: ["users"] as const,
  list: (filters?: UsersFilters) => ["users", "list", filters ?? {}] as const,
  page: (filters: UsersPageFilters) => ["users", "page", filters] as const,
  systemAdmins: ["users", "system-admins"] as const,
  detail: (id: string) => ["users", "detail", id] as const,
  me: (email: string) => ["users", "me", email] as const,
  nextEmployeeId: (status?: EmploymentStatus) =>
    ["users", "next-employee-id", status ?? "PERMANENT"] as const,
};

export function useUsers(
  filters?: UsersFilters,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: userKeys.list(filters),
    queryFn: () => fetchUsers(filters),
    enabled: options?.enabled ?? true,
    // Staff picker / directory: reuse one list; filter client-side (no per-keystroke API).
    staleTime: 5 * 60_000,
  });
}

export function useUsersPage(filters: UsersPageFilters) {
  return useQuery({
    queryKey: userKeys.page(filters),
    queryFn: () => fetchUsersPage(filters),
    placeholderData: (previous) => previous,
  });
}

export function useSystemAdmins() {
  return useQuery({
    queryKey: userKeys.systemAdmins,
    queryFn: fetchSystemAdmins,
  });
}

export function useNextEmployeeId(enabled: boolean, status?: EmploymentStatus) {
  return useQuery({
    queryKey: userKeys.nextEmployeeId(status),
    queryFn: () => fetchNextEmployeeId(status),
    enabled,
    staleTime: 0,
    refetchOnMount: "always",
  });
}

export function useUser(id: string | null) {
  return useQuery({
    queryKey: userKeys.detail(id ?? ""),
    queryFn: () => fetchUser(id!),
    enabled: Boolean(id),
    staleTime: 0,
    refetchOnMount: "always",
  });
}

export function useMe(email: string | null) {
  return useQuery({
    queryKey: userKeys.me(email ?? ""),
    queryFn: () => fetchMe(email!),
    enabled: Boolean(email),
    staleTime: 0,
    refetchOnMount: "always",
  });
}

export function useUpdateProfile(userId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateProfilePayload) => {
      if (!userId) throw new Error("Profile is not loaded yet");
      return patchUserProfile(userId, payload);
    },
    onSuccess: (user) => {
      queryClient.setQueryData(userKeys.detail(user.id), user);
      queryClient.setQueryData(userKeys.me(user.email), user);
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update profile");
    },
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateStaffPayload) => createUser(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      void queryClient.invalidateQueries({
        queryKey: ["users", "next-employee-id"],
      });
      void queryClient.invalidateQueries({ queryKey: leaveKeys.all });
      toast.success("Staff member created");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not create staff");
    },
  });
}

export function useImportStaff() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ file, actorRole }: { file: File; actorRole: Role }) =>
      importStaffCsv(file, actorRole),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      void queryClient.invalidateQueries({
        queryKey: ["users", "next-employee-id"],
      });
      void queryClient.invalidateQueries({ queryKey: leaveKeys.all });
    },
  });
}

export function useUpdateUser(userId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: StaffWritePayload) => {
      if (!userId) throw new Error("Staff record is not loaded yet");
      return updateUser(userId, payload);
    },
    onMutate: async () => {
      if (!userId) return {};
      const previous = queryClient.getQueryData<UserDetail>(userKeys.detail(userId));
      return { previousEmail: previous?.email ?? null };
    },
    onSuccess: (user, _payload, context) => {
      queryClient.setQueryData(userKeys.detail(user.id), user);
      queryClient.setQueryData(userKeys.me(user.email), user);
      bindSwitcherActor(user, context?.previousEmail);
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      void queryClient.invalidateQueries({
        queryKey: ["users", "next-employee-id"],
      });
      toast.success("Staff record updated");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update staff");
    },
  });
}

export function useDeleteUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      actorRole,
      status,
    }: {
      id: string;
      actorRole: Role;
      status: InactiveEmploymentStatus;
    }) => deleteUser(id, actorRole, status),
    onSuccess: (_user, variables) => {
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      toast.success(`Staff member marked as ${STATUS_LABELS[variables.status]}`);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not remove staff");
    },
  });
}

export function useReactivateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      actorRole,
      status,
    }: {
      id: string;
      actorRole: Role;
      status: ReactivateEmploymentStatus;
    }) => reactivateUser(id, actorRole, status),
    onSuccess: (user, variables) => {
      queryClient.setQueryData(userKeys.detail(user.id), user);
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["settings", "role-limits"] });
      toast.success(`Staff member reactivated as ${STATUS_LABELS[variables.status]}`);
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Could not reactivate staff",
      );
    },
  });
}
