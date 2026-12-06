"use client";

import { useEffect, useMemo } from "react";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useSystemAdmins, useUser, useUsers } from "@/hooks/use-users";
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
import { isSystemAdminView } from "@/lib/system-admins";
import { initials, type UserListItem } from "@/lib/users";

/** Soft-deleted / resigned staff must never become dashboard actors. */
const ACTIVE_SWITCHER_STATUSES = new Set([
  "PERMANENT",
  "PROBATION",
  "CONTRACT",
  "ACTIVE",
  "ON_LEAVE",
]);

function isActiveSwitcherUser(user: UserListItem) {
  return ACTIVE_SWITCHER_STATUSES.has(user.status);
}

export function resolveSwitcherUser(
  view: DashboardView,
  users: UserListItem[],
  storedId?: string,
) {
  const workspace = DASHBOARD_WORKSPACES[view];
  const activeUsers = users.filter(isActiveSwitcherUser);

  // Prefer an explicitly chosen *active* actor (HOD / Employee multi-identity).
  // Soft-deleted stored ids are ignored so they cannot stick in localStorage.
  if (storedId) {
    const byId = activeUsers.find((user) => user.id === storedId);
    if (byId) {
      if (view === "EMPLOYEE" || byId.role === view) return byId;
    }
  }

  // COO: active workspace email, then first active COO (no hardcoded staff id).
  if (view === "COO") {
    const byEmail = activeUsers.find(
      (user) => user.email.toLowerCase() === workspace.email.toLowerCase(),
    );
    if (byEmail) return byEmail;
    return activeUsers.find((user) => user.role === "COO");
  }

  if (workspace.employeeId) {
    const byStaffId = activeUsers.find(
      (user) => user.employeeId === workspace.employeeId,
    );
    if (byStaffId) return byStaffId;
  }

  const primary = activeUsers.find(
    (user) => user.email.toLowerCase() === workspace.email.toLowerCase(),
  );
  if (primary) return primary;

  const emails = new Set(workspace.lookupEmails.map((email) => email.toLowerCase()));
  const byEmail = activeUsers.find((user) => emails.has(user.email.toLowerCase()));
  if (byEmail) return byEmail;

  if (view !== "EMPLOYEE") {
    return activeUsers.find((user) => user.role === view);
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
  const systemAdminsQuery = useSystemAdmins();

  const switcherUsers = useMemo(
    () => [...(usersQuery.data ?? []), ...(systemAdminsQuery.data ?? [])],
    [systemAdminsQuery.data, usersQuery.data],
  );

  const actors = useMemo(() => {
    const map = {} as Record<DashboardView, UserListItem | undefined>;
    for (const view of DASHBOARD_VIEWS) {
      map[view] = resolveSwitcherUser(view, switcherUsers, actorIds[view]);
    }
    return map;
  }, [actorIds, switcherUsers]);

  useEffect(() => {
    if (!usersQuery.data && !systemAdminsQuery.data) return;
    const next = { ...actorIds };
    let changed = false;
    for (const view of DASHBOARD_VIEWS) {
      const user = actors[view];
      if (user) {
        // Only persist active actors.
        if (next[view] !== user.id) {
          next[view] = user.id;
          changed = true;
        }
      } else if (next[view] !== undefined) {
        // Drop stale / soft-deleted ids so they are never written back.
        delete next[view];
        changed = true;
      }
    }
    if (!changed) return;
    replaceActorIds(next);
  }, [actorIds, actors, replaceActorIds, systemAdminsQuery.data, usersQuery.data]);

  const selectActor = (view: DashboardView, userId: string) => {
    setActorId(view, userId);
  };

  return { actors, usersQuery, systemAdminsQuery, selectActor };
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
    displayName: isSystemAdminView(view)
      ? workspace.shortLabel
      : (user?.fullName ?? ""),
    firstName: isSystemAdminView(view)
      ? workspace.shortLabel
      : (user?.firstName ?? ""),
    initials: isSystemAdminView(view)
      ? workspace.shortLabel.slice(0, 2).toUpperCase()
      : user?.fullName
        ? initials(user.fullName)
        : workspace.shortLabel.slice(0, 2).toUpperCase(),
    title: isSystemAdminView(view)
      ? workspace.eyebrow
      : user?.department?.name ??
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
  const { actors, usersQuery, systemAdminsQuery } = useSwitcherActors();
  const users = usersQuery.data ?? [];
  const activeUsers = users.filter(isActiveSwitcherUser);
  const rolesPresent = new Set(activeUsers.map((user) => user.role));
  // Admin dashboards are always available (system accounts, not staff).
  for (const admin of systemAdminsQuery.data ?? []) {
    if (isActiveSwitcherUser(admin)) rolesPresent.add(admin.role);
  }
  for (const view of ["HR", "DI", "ADMIN_LOGISTICS"] as const) {
    rolesPresent.add(view);
  }

  return DASHBOARD_VIEWS.flatMap((view): SwitcherIdentity[] => {
    // Hide roles that have no active users (e.g. no COO → no COO option).
    // System admin views are always listed.
    if (!rolesPresent.has(view) && !isSystemAdminView(view)) return [];

    if (view === "EMPLOYEE") {
      const profiles = EMPLOYEE_SWITCHER_PROFILES.map((profile) => {
        const user = resolveProfileUser(profile, activeUsers);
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
      }).filter((identity) => Boolean(identity.user));

      // Fallback: any employee not covered by named profiles.
      if (profiles.length === 0) {
        const user = actors.EMPLOYEE ?? activeUsers.find((u) => u.role === "EMPLOYEE");
        if (!user) return [];
        return [
          {
            key: "EMPLOYEE",
            view: "EMPLOYEE" as const,
            label: DASHBOARD_WORKSPACES.EMPLOYEE.label,
            subtitle: user.fullName,
            user,
          },
        ];
      }
      return profiles;
    }

    if (view === "HOD") {
      const profiles = HOD_SWITCHER_PROFILES.map((profile) => {
        const user = resolveProfileUser(profile, activeUsers);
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
      }).filter((identity) => Boolean(identity.user));

      if (profiles.length === 0) {
        const user = actors.HOD ?? activeUsers.find((u) => u.role === "HOD");
        if (!user) return [];
        return [
          {
            key: "HOD",
            view: "HOD" as const,
            label: DASHBOARD_WORKSPACES.HOD.label,
            subtitle: user.fullName,
            user,
          },
        ];
      }
      return profiles;
    }

    const workspace = DASHBOARD_WORKSPACES[view];
    const user = actors[view];
    return [
      {
        key: view,
        view,
        label: workspace.label,
        subtitle: isSystemAdminView(view)
          ? workspace.email
          : user?.fullName || workspace.email,
        user,
      },
    ];
  });
}
