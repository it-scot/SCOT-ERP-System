export type DashboardView = "EMPLOYEE" | "HR" | "ADMIN_LOGISTICS" | "DI";

export const DASHBOARD_VIEWS: DashboardView[] = [
  "EMPLOYEE",
  "HR",
  "ADMIN_LOGISTICS",
  "DI",
];

export const DASHBOARD_VIEW_KEY = "scot-dashboard-view";

export const VIEW_PROFILES: Record<
  DashboardView,
  {
    label: string;
    shortLabel: string;
    name: string;
    initials: string;
    title: string;
  }
> = {
  EMPLOYEE: {
    label: "Employee Dashboard",
    shortLabel: "Employee",
    name: "Kasun Rathnayake",
    initials: "KR",
    title: "Mechanical Engineering",
  },
  HR: {
    label: "HR Dashboard",
    shortLabel: "HR",
    name: "Chamari Perera",
    initials: "CP",
    title: "Human Resources",
  },
  ADMIN_LOGISTICS: {
    label: "Admin & Logistics Dashboard",
    shortLabel: "Admin & Logistics",
    name: "Dinesh Jayawardena",
    initials: "DJ",
    title: "Admin & Logistic",
  },
  DI: {
    label: "DI Dashboard",
    shortLabel: "DI",
    name: "Nuwan Fernando",
    initials: "NF",
    title: "Digital Infrastructure",
  },
};

export function isDashboardView(value: string | null): value is DashboardView {
  return DASHBOARD_VIEWS.includes(value as DashboardView);
}
