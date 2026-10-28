"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  DASHBOARD_VIEW_KEY,
  VIEW_PROFILES,
  isDashboardView,
  type DashboardView,
} from "@/lib/dashboard-view";

type DashboardViewContextValue = {
  view: DashboardView;
  profile: (typeof VIEW_PROFILES)[DashboardView];
  setView: (view: DashboardView) => void;
};

const DashboardViewContext = createContext<DashboardViewContextValue | null>(null);

export function DashboardViewProvider({ children }: { children: ReactNode }) {
  const [view, setViewState] = useState<DashboardView>("EMPLOYEE");

  useEffect(() => {
    const stored = window.localStorage.getItem(DASHBOARD_VIEW_KEY);
    if (isDashboardView(stored)) setViewState(stored);
  }, []);

  const setView = (next: DashboardView) => {
    setViewState(next);
    window.localStorage.setItem(DASHBOARD_VIEW_KEY, next);
  };

  const value = useMemo(
    () => ({ view, profile: VIEW_PROFILES[view], setView }),
    [view],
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
