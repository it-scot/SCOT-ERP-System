import { apiGet, apiPost } from "@/lib/api";

export type ActivityKind = "visit" | "leave" | "ticket" | "booking" | "task" | "other" | "mixed";

export type ActivityDay = {
  date: string;
  visits: number;
  actions: number;
  leaveActions: number;
  ticketActions: number;
  bookingActions: number;
  taskActions: number;
  otherActions: number;
  score: number;
  dominantType: ActivityKind;
};

export type ActivityYear = {
  year: number;
  days: ActivityDay[];
  totals: {
    visits: number;
    actions: number;
    score: number;
    activeDays: number;
  };
};

export type ActivityRecap = {
  year: number;
  totals: ActivityYear["totals"];
  longestStreak: number;
  busiestDay: { date: string; score: number; visits: number; actions: number } | null;
  busiestMonth: { name: string; score: number } | null;
  favoriteKind: ActivityKind;
  campus: { leaves: number; tickets: number; bookings: number; tasks: number };
  milestones: string[];
  monthlyScores?: Array<{ month: string; score: number }>;
};

export type RecapSchedule = {
  year: number;
  month: number;
  unlocked: boolean;
  label: string;
  unlocksText: string;
  daysUntilUnlock: number;
};

/**
 * Automatic continuous annual recap schedule (Asia/Colombo YYYY-MM-DD):
 * - Dec 1 – Dec 31 of year Y: "<Y> Recap" enabled
 * - Jan 1 – Nov 30 of year Y: "<Y> Recap" disabled (unlocks Dec 1, Y)
 * Rolls over automatically on Jan 1 every year forever.
 */
export function getRecapSchedule(todayDateKey: string): RecapSchedule {
  const year = Number(todayDateKey.slice(0, 4));
  const month = Number(todayDateKey.slice(5, 7));
  const unlocked = month === 12;
  let daysUntilUnlock = 0;
  if (!unlocked) {
    const nowMs = new Date(`${todayDateKey}T00:00:00+05:30`).getTime();
    const unlockMs = new Date(`${year}-12-01T00:00:00+05:30`).getTime();
    daysUntilUnlock = Math.max(0, Math.ceil((unlockMs - nowMs) / 86_400_000));
  }
  return {
    year,
    month,
    unlocked,
    label: `${year} Recap`,
    unlocksText: unlocked
      ? `Available until Dec 31, ${year}`
      : `Unlocks in December ${year}`,
    daysUntilUnlock,
  };
}

export function fetchActivityYear(userId: string, year: number) {
  return apiGet<ActivityYear>("/activity/year", {
    userId,
    year: String(year),
  });
}

export function fetchActivityRecap(userId: string, year: number) {
  return apiGet<ActivityRecap>("/activity/recap", {
    userId,
    year: String(year),
  });
}

export function recordActivityVisit(actorUserId: string) {
  return apiPost<{ date: string; visits: number; actions: number; score: number }>(
    "/activity/visit",
    { actorUserId },
  );
}

export const ACTIVITY_KIND_LABELS: Record<ActivityKind, string> = {
  visit: "Visits",
  leave: "Leave",
  ticket: "Helpdesk",
  booking: "Bookings",
  task: "Tasks",
  other: "Other actions",
  mixed: "Mixed activity",
};
