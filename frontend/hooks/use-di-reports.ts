import { useQuery } from "@tanstack/react-query";
import {
  fetchDepartmentReport,
  type ReportScope,
} from "@/lib/di-reports";
import type { Role } from "@/lib/users";

export const diReportKeys = {
  all: ["di-reports"] as const,
  department: (filters: {
    actorUserId: string;
    from: string;
    to: string;
    type: ReportScope;
  }) => ["di-reports", "department", filters] as const,
};

export function useDepartmentReport(filters: {
  actorUserId: string | null;
  actorRole: Role | null;
  from: string;
  to: string;
  type: ReportScope;
}) {
  return useQuery({
    queryKey: diReportKeys.department({
      actorUserId: filters.actorUserId ?? "",
      from: filters.from,
      to: filters.to,
      type: filters.type,
    }),
    queryFn: () =>
      fetchDepartmentReport({
        actorUserId: filters.actorUserId!,
        actorRole: filters.actorRole!,
        from: filters.from,
        to: filters.to,
        type: filters.type,
      }),
    enabled: Boolean(filters.actorUserId && filters.actorRole === "DI"),
  });
}
