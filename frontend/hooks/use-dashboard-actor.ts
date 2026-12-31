"use client";

import { useEffect, useMemo } from "react";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useSystemAdmins, useUser, useUsers } from "@/hooks/use-users";
import { setApiActor } from "@/lib/api";
import {
  DASHBOARD_VIEWS,
  DASHBOARD_WORKSPACES,
  type DashboardView,
} from "@/lib/dashboard-view";
import { isSystemAdminView } from "@/lib/system-admins";
import {
  formatStaffCardName,
  initials,
  ROLE_LABELS,
  type Role,
  type UserListItem,
} from "@/lib/users";

/** Soft-deleted / resigned staff must never become dashboard actors. */
const ACTIVE_SWITCHER_STATUSES = new Set([
  "PERMANENT",
  "PROBATION",
  "CONTRACT",
  "INTERN",
  "TRAINEE",
  "ACTIVE",
  "ON_LEAVE",
]);

/** Admin dashboards shown first in the switcher. */
const ADMIN_SWITCHER_ORDER: DashboardView[] = ["DI", "ADMIN_LOGISTICS", "HR"];

function isActiveSwitcherUser(user: UserListItem) {
  return ACTIVE_SWITCHER_STATUSES.has(user.status);
}

/** Map a user to the dashboard view they should open (preserves role routing). */
export function dashboardViewForUser(user: UserListItem): DashboardView {
  if (user.role === "DI" || user.role === "ADMIN_LOGISTICS" || user.role === "HR") {
    return user.role;
  }
  if (user.role === "HOD") return "HOD";
  if (user.role === "COO") return "COO";
  return "EMPLOYEE";
}

function switcherLabelForUser(user: UserListItem) {
  if (user.isSystemAdmin || isSystemAdminView(user.role)) {
    return DASHBOARD_WORKSPACES[user.role as DashboardView]?.label ?? ROLE_LABELS[user.role];
  }
  return formatStaffCardName(user);
}

function switcherSubtitleForUser(user: UserListItem) {
  const parts = [
    ROLE_LABELS[user.role as Role] ?? user.role,
    user.department?.name,
    user.employeeId ? `ID ${user.employeeId}` : null,
    user.email,
  ].filter(Boolean);
  return parts.join(" · ");
}

export function resolveSwitcherUser(
  view: DashboardView,
  users: UserListItem[],
  storedId?: string,
) {
  const workspace = DASHBOARD_WORKSPACES[view];
  const activeUsers = users.filter(isActiveSwitcherUser);
  const eligibleUsers =
    view === "EMPLOYEE"
      ? activeUsers.filter((user) => !user.isSystemAdmin && dashboardViewForUser(user) === "EMPLOYEE")
      : activeUsers.filter((user) => user.role === view);

  // Prefer an explicitly chosen *active* actor matching the view's role.
  // Soft-deleted or role-mismatched stored ids are ignored so they cannot stick in localStorage.
  if (storedId) {
    const byId = eligibleUsers.find((user) => user.id === storedId);
    if (byId) return byId;
  }

  // COO: active workspace email, then first active COO (no hardcoded staff id).
  if (view === "COO") {
    const byEmail = eligibleUsers.find(
      (user) => user.email.toLowerCase() === workspace.email.toLowerCase(),
    );
    if (byEmail) return byEmail;
    return eligibleUsers[0];
  }

  if (workspace.employeeId) {
    const byStaffId = eligibleUsers.find(
      (user) => user.employeeId === workspace.employeeId,
    );
    if (byStaffId) return byStaffId;
  }

  const primary = eligibleUsers.find(
    (user) => user.email.toLowerCase() === workspace.email.toLowerCase(),
  );
  if (primary) return primary;

  const emails = new Set(workspace.lookupEmails.map((email) => email.toLowerCase()));
  const byEmail = eligibleUsers.find((user) => emails.has(user.email.toLowerCase()));
  if (byEmail) return byEmail;

  if (view === "EMPLOYEE") {
    return (
      eligibleUsers.find((user) => user.role === "EMPLOYEE") ??
      eligibleUsers[0]
    );
  }

  return eligibleUsers[0];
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
  if (resolved) {
    setApiActor({ id: resolved.id, role: resolved.role });
  }
  const detailQuery = useUser(resolved?.id ?? null);
  const user = detailQuery.data ?? resolved;
  const shortName = user
    ? formatStaffCardName(user).split(" ")[0] || formatStaffCardName(user)
    : workspace.shortLabel;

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
      : user
        ? formatStaffCardName(user)
        : "",
    firstName: isSystemAdminView(view)
      ? workspace.shortLabel
      : (user?.firstName ?? shortName),
    initials: isSystemAdminView(view)
      ? workspace.shortLabel.slice(0, 2).toUpperCase()
      : user
        ? initials(formatStaffCardName(user))
        : workspace.shortLabel.slice(0, 2).toUpperCase(),
    title: isSystemAdminView(view)
      ? workspace.eyebrow
      : user?.department?.name ?? workspace.eyebrow,
    switcherShortLabel: isSystemAdminView(view)
      ? workspace.shortLabel
      : shortName,
  };
}

export type SwitcherIdentity = {
  key: string;
  view: DashboardView;
  label: string;
  subtitle: string;
  group: "admin" | "employee";
  user?: UserListItem;
};

export function useSwitcherIdentities(): SwitcherIdentity[] {
  const { actors, usersQuery, systemAdminsQuery } = useSwitcherActors();
  const staff = (usersQuery.data ?? []).filter(isActiveSwitcherUser);
  const admins = (systemAdminsQuery.data ?? []).filter(isActiveSwitcherUser);

  const adminByRole = new Map(admins.map((user) => [user.role, user] as const));

  const adminIdentities: SwitcherIdentity[] = ADMIN_SWITCHER_ORDER.map((view) => {
    const workspace = DASHBOARD_WORKSPACES[view];
    const user = adminByRole.get(view) ?? actors[view];
    return {
      key: `admin:${view}`,
      view,
      label: workspace.label,
      subtitle: user?.email ?? workspace.email,
      group: "admin" as const,
      user,
    };
  });

  const employeeIdentities: SwitcherIdentity[] = [...staff]
    .sort((a, b) =>
      formatStaffCardName(a).localeCompare(formatStaffCardName(b), undefined, {
        sensitivity: "base",
      }),
    )
    .map((user) => ({
      key: `staff:${user.id}`,
      view: dashboardViewForUser(user),
      label: switcherLabelForUser(user),
      subtitle: switcherSubtitleForUser(user),
      group: "employee" as const,
      user,
    }));

  return [...adminIdentities, ...employeeIdentities];
}
