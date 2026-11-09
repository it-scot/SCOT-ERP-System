"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DASHBOARD_VIEW_KEY,
  DASHBOARD_VIEWS,
  DASHBOARD_WORKSPACES,
  isDashboardView,
  readStoredActorIds,
  writeStoredActorIds,
  type DashboardView,
  type DashboardWorkspace,
} from "@/lib/dashboard-view";

type DashboardViewContextValue = {
  view: DashboardView;
  profile: DashboardWorkspace;
  ready: boolean;
  setView: (view: DashboardView) => void;
  actorIds: Partial<Record<DashboardView, string>>;
  setActorId: (view: DashboardView, userId: string) => void;
  replaceActorIds: (ids: Partial<Record<DashboardView, string>>) => void;
};

const DashboardViewContext = createContext<DashboardViewContextValue | null>(null);

export function DashboardViewProvider({ children }: { children: ReactNode }) {
  const [view, setViewState] = useState<DashboardView>("EMPLOYEE");
  const [actorIds, setActorIds] = useState<Partial<Record<DashboardView, string>>>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(DASHBOARD_VIEW_KEY);
    if (isDashboardView(stored)) setViewState(stored);
    setActorIds(readStoredActorIds());
    setReady(true);
  }, []);

  const setView = useCallback((next: DashboardView) => {
    setViewState(next);
    window.localStorage.setItem(DASHBOARD_VIEW_KEY, next);
  }, []);

  const setActorId = useCallback((nextView: DashboardView, userId: string) => {
    setActorIds((current) => {
      if (current[nextView] === userId) return current;
      const next = { ...current, [nextView]: userId };
      writeStoredActorIds(next);
      return next;
    });
  }, []);

  const replaceActorIds = useCallback((ids: Partial<Record<DashboardView, string>>) => {
    setActorIds((current) => {
      const same =
        DASHBOARD_VIEWS.every((key) => current[key] === ids[key]) &&
        Object.keys(ids).every((key) =>
          DASHBOARD_VIEWS.includes(key as DashboardView)
            ? current[key as DashboardView] === ids[key as DashboardView]
            : true,
        );
      if (same) return current;
      writeStoredActorIds(ids);
      return ids;
    });
  }, []);

  const value = useMemo(
    () => ({
      view,
      profile: DASHBOARD_WORKSPACES[view],
      ready,
      setView,
      actorIds,
      setActorId,
      replaceActorIds,
    }),
    [actorIds, ready, replaceActorIds, setActorId, setView, view],
  );

  return (
    <DashboardViewContext.Provider value={value}>{children}</DashboardViewContext.Provider>
  );
}

export function useDashboardView() {
  const context = useContext(DashboardViewContext);
  if (!context) {
    throw new Error("useDashboardView must be used within DashboardViewProvider");
  }
  return context;
}
