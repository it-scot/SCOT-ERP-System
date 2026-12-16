"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNotifications } from "@/hooks/use-notifications";
import type { DashboardView } from "@/lib/dashboard-view";
import {
  notificationTabPath,
  pathMatchesTab,
  readSeenTabNotifications,
  writeSeenTabNotifications,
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
) {
  const query = useNotifications(userId);
  const [seen, setSeen] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (!userId) {
      setSeen({});
      return;
    }
    setSeen(readSeenTabNotifications(userId));
  }, [userId]);

  const counts = useMemo(() => {
    const next: Record<string, number> = {};
    for (const item of query.data?.items ?? []) {
      if (item.isRead) continue;
      const tab = notificationTabPath(item, view);
      if (!tab) continue;
      if ((seen[tab] ?? []).includes(item.id)) continue;
      next[tab] = (next[tab] ?? 0) + 1;
    }
    return next;
  }, [query.data?.items, seen, view]);

  const acknowledgeTab = useCallback(
    (tab: string) => {
      if (!userId) return;
      const ids = (query.data?.items ?? [])
        .filter((item) => !item.isRead && notificationTabPath(item, view) === tab)
        .map((item) => item.id);
      if (ids.length === 0) return;
      setSeen((current) => {
        const merged = Array.from(new Set([...(current[tab] ?? []), ...ids]));
        const next = { ...current, [tab]: merged };
        writeSeenTabNotifications(userId, next);
        return next;
      });
    },
    [query.data?.items, userId, view],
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

  return { counts };
}
