"use client";

import { useEffect, useMemo } from "react";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useUser, useUsers } from "@/hooks/use-users";
import {
  DASHBOARD_VIEWS,
  DASHBOARD_WORKSPACES,
  EMPLOYEE_SWITCHER_PROFILES,
  findEmployeeSwitcherProfile,
  findHodSwitcherProfile,
  HOD_SWITCHER_PROFILES,
  type DashboardView,
  type EmployeeSwitcherProfile,
  type HodSwitcherProfile,
} from "@/lib/dashboard-view";
import { initials, type UserListItem } from "@/lib/users";

export function resolveSwitcherUser(
  view: DashboardView,
  users: UserListItem[],
  storedId?: string,
) {
  const workspace = DASHBOARD_WORKSPACES[view];

  // Prefer an explicitly chosen actor (needed so HOD can switch ME / Marketing / Finance).
  if (storedId) {
    const byId = users.find((user) => user.id === storedId);
    if (byId) {
      if (view === "EMPLOYEE" || byId.role === view) return byId;
    }
  }

  if (workspace.employeeId) {
    const byStaffId = users.find((user) => user.employeeId === workspace.employeeId);
    if (byStaffId) return byStaffId;
  }

  const primary = users.find(
    (user) => user.email.toLowerCase() === workspace.email.toLowerCase(),
  );
  if (primary) return primary;

  const emails = new Set(workspace.lookupEmails.map((email) => email.toLowerCase()));
  const byEmail = users.find((user) => emails.has(user.email.toLowerCase()));
  if (byEmail) return byEmail;

  if (view !== "EMPLOYEE") {
    return users.find((user) => user.role === view);
  }

  return undefined;
}

function resolveProfileUser(
  profile: Pick<HodSwitcherProfile | EmployeeSwitcherProfile, "email" | "employeeId">,
  users: UserListItem[],
) {
  return (
    users.find((user) => user.email.toLowerCase() === profile.email.toLowerCase()) ??
    users.find((user) => user.employeeId === profile.employeeId)
  );
}

export function useSwitcherActors() {
  const { actorIds, setActorId, replaceActorIds } = useDashboardView();
  const usersQuery = useUsers();

  const actors = useMemo(() => {
    const map = {} as Record<DashboardView, UserListItem | undefined>;
    for (const view of DASHBOARD_VIEWS) {
      map[view] = resolveSwitcherUser(view, usersQuery.data ?? [], actorIds[view]);
    }
    return map;
  }, [actorIds, usersQuery.data]);

  useEffect(() => {
    if (!usersQuery.data) return;
    const next = { ...actorIds };
    let changed = false;
    for (const view of DASHBOARD_VIEWS) {
      const user = actors[view];
      if (user && next[view] !== user.id) {
        next[view] = user.id;
        changed = true;
      }
    }
    if (!changed) return;
    replaceActorIds(next);
  }, [actorIds, actors, replaceActorIds, usersQuery.data]);

  const selectActor = (view: DashboardView, userId: string) => {
    setActorId(view, userId);
  };

  return { actors, usersQuery, selectActor };
}

export function useDashboardActor() {
  const { view } = useDashboardView();
  const { actors, usersQuery } = useSwitcherActors();
  const workspace = DASHBOARD_WORKSPACES[view];
  const resolved = actors[view];
  const detailQuery = useUser(resolved?.id ?? null);
  const user = detailQuery.data ?? resolved;
  const hodProfile = view === "HOD" ? findHodSwitcherProfile(user) : null;
  const employeeProfile = view === "EMPLOYEE" ? findEmployeeSwitcherProfile(user) : null;

  return {
    view,
    workspace,
    email: user?.email ?? workspace.email,
    user,
    detail: detailQuery.data,
    query: {
      isLoading:
        usersQuery.isLoading || Boolean(resolved?.id && detailQuery.isLoading && !detailQuery.data),
      isError: Boolean(detailQuery.isError || (usersQuery.isError && !resolved)),
      error: detailQuery.error ?? usersQuery.error,
      refetch: () => {
        void usersQuery.refetch();
        if (resolved?.id) void detailQuery.refetch();
      },
    },
    displayName: user?.fullName ?? "",
    firstName: user?.firstName ?? "",
    initials: user?.fullName
      ? initials(user.fullName)
      : workspace.shortLabel.slice(0, 2).toUpperCase(),
    title:
      user?.department?.name ??
      hodProfile?.department ??
      employeeProfile?.department ??
      workspace.eyebrow,
    switcherShortLabel:
      hodProfile?.shortLabel ?? employeeProfile?.shortLabel ?? workspace.shortLabel,
  };
}

export type SwitcherIdentity = {
  key: string;
  view: DashboardView;
  label: string;
  subtitle: string;
  user?: UserListItem;
  hodProfile?: HodSwitcherProfile;
  employeeProfile?: EmployeeSwitcherProfile;
};

export function useSwitcherIdentities(): SwitcherIdentity[] {
  const { actors, usersQuery } = useSwitcherActors();
  const users = usersQuery.data ?? [];

  return DASHBOARD_VIEWS.flatMap((view) => {
    if (view === "EMPLOYEE") {
      return EMPLOYEE_SWITCHER_PROFILES.map((profile) => {
        const user = resolveProfileUser(profile, users);
        return {
          key: `EMPLOYEE:${profile.key}`,
          view: "EMPLOYEE" as const,
          label: profile.label,
          subtitle: user
            ? `${user.fullName} · ${profile.department}`
            : `${profile.email} · ${profile.department}`,
          user,
          employeeProfile: profile,
        };
      });
    }

    if (view === "HOD") {
      return HOD_SWITCHER_PROFILES.map((profile) => {
        const user = resolveProfileUser(profile, users);
        return {
          key: `HOD:${profile.key}`,
          view: "HOD" as const,
          label: profile.label,
          subtitle: user
            ? `${user.fullName} · ${profile.department}`
            : `${profile.email} · ${profile.department}`,
          user,
          hodProfile: profile,
        };
      });
    }

    const workspace = DASHBOARD_WORKSPACES[view];
    const user = actors[view];
    return [
      {
        key: view,
        view,
        label: workspace.label,
        subtitle: user?.fullName || workspace.email,
        user,
      },
    ];
  });
}
