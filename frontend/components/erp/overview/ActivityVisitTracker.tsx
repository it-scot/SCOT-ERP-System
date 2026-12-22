"use client";

import { useEffect, useRef } from "react";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useRecordActivityVisit } from "@/hooks/use-activity";
import { colomboDateKey } from "@/lib/bookings";

/** Records one website visit per user per Colombo day in this browser session. */
export function ActivityVisitTracker() {
  const actor = useDashboardActor();
  const { mutateAsync } = useRecordActivityVisit();
  const sent = useRef<string | null>(null);
  const userId = actor.user?.id ?? null;

  useEffect(() => {
    if (!userId) return;
    const key = `scot-visit:${userId}:${colomboDateKey()}`;
    if (sent.current === key) return;
    if (typeof window !== "undefined" && sessionStorage.getItem(key)) {
      sent.current = key;
      return;
    }
    sent.current = key;
    void mutateAsync(userId)
      .then(() => {
        sessionStorage.setItem(key, "1");
      })
      .catch(() => {
        sent.current = null;
      });
  }, [mutateAsync, userId]);

  return null;
}
