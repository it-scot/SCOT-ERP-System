import { useQuery } from "@tanstack/react-query";
import { fetchDepartments } from "@/lib/departments";

export const departmentKeys = {
  all: ["departments"] as const,
};

export function useDepartments(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: departmentKeys.all,
    queryFn: fetchDepartments,
    enabled: options?.enabled ?? true,
  });
}
