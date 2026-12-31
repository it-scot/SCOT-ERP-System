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
import { setApiActor } from "@/lib/api";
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
  switchActor: (view: DashboardView, userId?: string) => void;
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
    const initialView: DashboardView = isDashboardView(stored) ? stored : "EMPLOYEE";
    const storedIds = readStoredActorIds();
    const initialId = storedIds[initialView];
    setApiActor(initialId ? { id: initialId, role: initialView } : null);
    setViewState(initialView);
    setActorIds(storedIds);
    setReady(true);
  }, []);

  const setView = useCallback(
    (next: DashboardView) => {
      window.localStorage.setItem(DASHBOARD_VIEW_KEY, next);
      const nextId = actorIds[next] ?? readStoredActorIds()[next];
      setApiActor(nextId ? { id: nextId, role: next } : null);
      setViewState(next);
    },
    [actorIds],
  );

  const setActorId = useCallback(
    (nextView: DashboardView, userId: string) => {
      if (nextView === view) {
        setApiActor({ id: userId, role: nextView });
      }
      setActorIds((current) => {
        if (current[nextView] === userId) return current;
        const next = { ...current, [nextView]: userId };
        writeStoredActorIds(next);
        return next;
      });
    },
    [view],
  );

  const replaceActorIds = useCallback(
    (ids: Partial<Record<DashboardView, string>>) => {
      const currentId = ids[view];
      setApiActor(currentId ? { id: currentId, role: view } : null);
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
    },
    [view],
  );

  const switchActor = useCallback(
    (nextView: DashboardView, userId?: string) => {
      window.localStorage.setItem(DASHBOARD_VIEW_KEY, nextView);
      const resolvedId = userId ?? actorIds[nextView] ?? readStoredActorIds()[nextView];
      setApiActor(resolvedId ? { id: resolvedId, role: nextView } : null);
      if (userId) {
        setActorIds((current) => {
          if (current[nextView] === userId) return current;
          const next = { ...current, [nextView]: userId };
          writeStoredActorIds(next);
          return next;
        });
      }
      setViewState(nextView);
    },
    [actorIds],
  );

  const value = useMemo(
    () => ({
      view,
      profile: DASHBOARD_WORKSPACES[view],
      ready,
      setView,
      switchActor,
      actorIds,
      setActorId,
      replaceActorIds,
    }),
    [actorIds, ready, replaceActorIds, setActorId, setView, switchActor, view],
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
