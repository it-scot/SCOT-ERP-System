"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNotifications } from "@/hooks/use-notifications";
import type { DashboardView } from "@/lib/dashboard-view";
import {
  notificationSubTabKey,
  notificationTabPath,
  pathMatchesTab,
  pruneSeenTabNotifications,
  readSeenTabNotifications,
  writeSeenTabNotifications,
  type NotificationSubTabKey,
  type TabBellOptions,
} from "@/lib/notification-tabs";

const SCROLL_THRESHOLD = 12;

function isSidebarScroll(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest("aside, nav, [data-sidebar]"));
}

export function useTabNotificationBells(
  userId: string | null,
  view: DashboardView,
  path: string,
  options?: TabBellOptions,
) {
  const query = useNotifications(userId);
  const [seenStore, setSeenStore] = useState<{
    userId: string | null;
    map: Record<string, string[]>;
  }>(() => ({
    userId,
    map: userId ? readSeenTabNotifications(userId) : {},
  }));
  const hasTeam = options?.hasTeam;
  const isFinanceHod = options?.isFinanceHod;

  const seen = useMemo(() => {
    if (!userId) return {};
    const base =
      seenStore.userId === userId
        ? seenStore.map
        : readSeenTabNotifications(userId);
    if (!query.data) return base;
    const unreadIds = new Set(
      query.data.items.filter((item) => !item.isRead).map((item) => item.id),
    );
    return pruneSeenTabNotifications(base, unreadIds);
  }, [query.data, seenStore, userId]);

  const counts = useMemo(() => {
    const next: Record<string, number> = {};
    const tabOpts: TabBellOptions = { hasTeam, isFinanceHod };
    for (const item of query.data?.items ?? []) {
      if (item.isRead) continue;
      const tab = notificationTabPath(item, view, tabOpts);
      if (!tab) continue;
      if ((seen[tab] ?? []).includes(item.id)) continue;
      next[tab] = (next[tab] ?? 0) + 1;
    }
    return next;
  }, [hasTeam, isFinanceHod, query.data?.items, seen, view]);

  const subTabCounts = useMemo(() => {
    const next: Partial<Record<NotificationSubTabKey, number>> = {};
    const tabOpts: TabBellOptions = { hasTeam, isFinanceHod };
    for (const item of query.data?.items ?? []) {
      if (item.isRead) continue;
      const tab = notificationTabPath(item, view, tabOpts);
      if (tab && (seen[tab] ?? []).includes(item.id)) continue;
      const subTab = notificationSubTabKey(item, view);
      if (!subTab) continue;
      next[subTab] = (next[subTab] ?? 0) + 1;
    }
    return next;
  }, [hasTeam, isFinanceHod, query.data?.items, seen, view]);

  const acknowledgeTab = useCallback(
    (tab: string) => {
      if (!userId) return;
      const tabOpts: TabBellOptions = { hasTeam, isFinanceHod };
      const unreadIds = new Set(
        (query.data?.items ?? [])
          .filter((item) => !item.isRead)
          .map((item) => item.id),
      );
      const ids = (query.data?.items ?? [])
        .filter(
          (item) =>
            !item.isRead && notificationTabPath(item, view, tabOpts) === tab,
        )
        .map((item) => item.id);
      if (ids.length === 0) return;
      setSeenStore((current) => {
        const base =
          current.userId === userId
            ? current.map
            : readSeenTabNotifications(userId);
        const pruned = pruneSeenTabNotifications(base, unreadIds);
        const merged = Array.from(new Set([...(pruned[tab] ?? []), ...ids]));
        const next = { ...pruned, [tab]: merged };
        writeSeenTabNotifications(userId, next);
        return { userId, map: next };
      });
    },
    [hasTeam, isFinanceHod, query.data?.items, userId, view],
  );

  useEffect(() => {
    if (!userId) return;
    const tab = Object.keys(counts).find((item) => pathMatchesTab(path, item));
    if (!tab || (counts[tab] ?? 0) === 0) return;

    const startY = window.scrollY;
    let done = false;

    const dismiss = () => {
      if (done) return;
      done = true;
      acknowledgeTab(tab);
    };

    const onScroll = (event: Event) => {
      if (isSidebarScroll(event.target)) return;
      if (event.target instanceof Element && event.target !== document.documentElement && event.target !== document.body) {
        if (event.target.scrollTop >= SCROLL_THRESHOLD) dismiss();
        return;
      }
      if (Math.abs(window.scrollY - startY) >= SCROLL_THRESHOLD || window.scrollY >= SCROLL_THRESHOLD) {
        dismiss();
      }
    };

    const onWheel = (event: WheelEvent) => {
      if (isSidebarScroll(event.target)) return;
      if (Math.abs(event.deltaY) >= 2 || Math.abs(event.deltaX) >= 2) dismiss();
    };

    const onTouchMove = (event: TouchEvent) => {
      if (isSidebarScroll(event.target)) return;
      dismiss();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });

    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchmove", onTouchMove);
    };
  }, [acknowledgeTab, counts, path, userId]);

  return { counts, subTabCounts, acknowledgeTab };
}

/** Lightweight hook for multi-tab workspace screens to show animated sub-tab bells from the shared cache. */
export function useSubTabNotificationCounts(
  userId: string | null,
  view: DashboardView,
): Partial<Record<NotificationSubTabKey, number>> {
  const query = useNotifications(userId);
  return useMemo(() => {
    const next: Partial<Record<NotificationSubTabKey, number>> = {};
    for (const item of query.data?.items ?? []) {
      if (item.isRead) continue;
      const subTab = notificationSubTabKey(item, view);
      if (!subTab) continue;
      next[subTab] = (next[subTab] ?? 0) + 1;
    }
    return next;
  }, [query.data?.items, view]);
}
