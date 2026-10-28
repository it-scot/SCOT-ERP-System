"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  DASHBOARD_VIEW_KEY,
  DASHBOARD_WORKSPACES,
  isDashboardView,
  type DashboardView,
  type DashboardWorkspace,
} from "@/lib/dashboard-view";

type DashboardViewContextValue = {
  view: DashboardView;
  profile: DashboardWorkspace;
  ready: boolean;
  setView: (view: DashboardView) => void;
};

const DashboardViewContext = createContext<DashboardViewContextValue | null>(null);

export function DashboardViewProvider({ children }: { children: ReactNode }) {
  const [view, setViewState] = useState<DashboardView>("EMPLOYEE");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(DASHBOARD_VIEW_KEY);
    if (isDashboardView(stored)) setViewState(stored);
    setReady(true);
  }, []);

  const setView = (next: DashboardView) => {
    setViewState(next);
    window.localStorage.setItem(DASHBOARD_VIEW_KEY, next);
  };

  const value = useMemo(
    () => ({ view, profile: DASHBOARD_WORKSPACES[view], ready, setView }),
    [ready, view],
  );

  return <DashboardViewContext.Provider value={value}>{children}</DashboardViewContext.Provider>;
}

export function useDashboardView() {
  const context = useContext(DashboardViewContext);
  if (!context) {
    throw new Error("useDashboardView must be used within DashboardViewProvider");
  }
  return context;
}
