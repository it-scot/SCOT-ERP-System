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
};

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
