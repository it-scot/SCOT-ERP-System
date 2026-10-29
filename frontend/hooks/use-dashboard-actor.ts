"use client";

import { useEffect, useMemo, useState } from "react";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useUser, useUsers } from "@/hooks/use-users";
import {
  DASHBOARD_VIEWS,
  DASHBOARD_WORKSPACES,
  readStoredActorIds,
  writeStoredActorIds,
  type DashboardView,
} from "@/lib/dashboard-view";
import { initials, type UserListItem } from "@/lib/users";

export function resolveSwitcherUser(
  view: DashboardView,
  users: UserListItem[],
  storedId?: string,
) {
  const workspace = DASHBOARD_WORKSPACES[view];

  if (workspace.employeeId) {
    const byStaffId = users.find((user) => user.employeeId === workspace.employeeId);
    if (byStaffId) return byStaffId;
  }

  const primary = users.find(
    (user) => user.email.toLowerCase() === workspace.email.toLowerCase(),
  );
  if (primary) return primary;

  if (storedId) {
    const byId = users.find((user) => user.id === storedId);
    if (byId) return byId;
  }

  const emails = new Set(workspace.lookupEmails.map((email) => email.toLowerCase()));
  const byEmail = users.find((user) => emails.has(user.email.toLowerCase()));
  if (byEmail) return byEmail;

  if (view !== "EMPLOYEE") {
    return users.find((user) => user.role === view);
  }

  return undefined;
}

function useStoredActorIds() {
  const [storedIds, setStoredIds] = useState<Partial<Record<DashboardView, string>>>({});

  useEffect(() => {
    setStoredIds(readStoredActorIds());
  }, []);

  return { storedIds, setStoredIds };
}

export function useSwitcherActors() {
  const usersQuery = useUsers();
  const { storedIds, setStoredIds } = useStoredActorIds();

  const actors = useMemo(() => {
    const map = {} as Record<DashboardView, UserListItem | undefined>;
    for (const view of DASHBOARD_VIEWS) {
      map[view] = resolveSwitcherUser(view, usersQuery.data ?? [], storedIds[view]);
    }
    return map;
  }, [storedIds, usersQuery.data]);

  useEffect(() => {
    if (!usersQuery.data) return;
    const next = { ...storedIds };
    let changed = false;
    for (const view of DASHBOARD_VIEWS) {
      const user = actors[view];
      if (user && next[view] !== user.id) {
        next[view] = user.id;
        changed = true;
      }
    }
    if (!changed) return;
    writeStoredActorIds(next);
    setStoredIds(next);
  }, [actors, setStoredIds, storedIds, usersQuery.data]);

  return { actors, usersQuery };
}

export function useDashboardActor() {
  const { view } = useDashboardView();
  const { actors, usersQuery } = useSwitcherActors();
  const workspace = DASHBOARD_WORKSPACES[view];
  const resolved = actors[view];
  const detailQuery = useUser(resolved?.id ?? null);
  const user = detailQuery.data ?? resolved;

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
    title: user?.department?.name ?? workspace.eyebrow,
  };
}

export function useSwitcherIdentities() {
  const { actors } = useSwitcherActors();
  return DASHBOARD_VIEWS.map((view) => {
    const workspace = DASHBOARD_WORKSPACES[view];
    const user = actors[view];
    return {
      view,
      workspace,
      user,
      name: user?.fullName ?? "",
    };
  });
}
