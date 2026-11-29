"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { EmployeeMultiSelect } from "@/components/erp/tasks/EmployeeMultiSelect";
import { useAssignInterDeptRequest } from "@/hooks/use-inter-dept-requests";
import { useUsers } from "@/hooks/use-users";
import type { InterDeptRequest } from "@/lib/inter-dept-requests";

export function AssignInterDeptRequestDialog({
  open,
  request,
  actorUserId,
  departmentId,
  onClose,
}: {
  open: boolean;
  request: InterDeptRequest;
  actorUserId: string;
  departmentId: string | null;
  onClose: () => void;
}) {
  const assign = useAssignInterDeptRequest(actorUserId);
  const teamQuery = useUsers(departmentId ? { departmentId } : undefined);
  const already = useMemo(
    () => new Set(request.assignments.map((row) => row.assignedToId)),
    [request.assignments],
  );
  const team = useMemo(
    () =>
      (teamQuery.data ?? []).filter(
        (user) =>
          user.id !== actorUserId &&
          !already.has(user.id) &&
          user.status !== "RESIGNED" &&
          user.status !== "TERMINATED",
      ),
    [actorUserId, already, teamQuery.data],
  );
  const [assignedToIds, setAssignedToIds] = useState<string[]>([]);

  const close = () => {
    if (assign.isPending) return;
    setAssignedToIds([]);
    onClose();
  };

  const submit = async () => {
    if (assignedToIds.length === 0) {
      toast.error("Select at least one employee");
      return;
    }
    try {
      await assign.mutateAsync({ id: request.id, assignedToIds });
      setAssignedToIds([]);
      onClose();
    } catch {
      // toast handled
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[90] grid place-items-center bg-navy/40 p-4 backdrop-blur-sm dark:bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-labelledby="assign-request-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.96, y: 16, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            className="w-full max-w-md rounded-2xl border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b px-5 py-4">
              <div>
                <h2
                  id="assign-request-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  Assign to team
                </h2>
                <p className="mt-0.5 font-sans text-xs text-slate-500">{request.title}</p>
              </div>
              <button
                type="button"
                onClick={close}
                className="grid size-8 place-items-center rounded-md hover:bg-muted"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Employees</span>
                <EmployeeMultiSelect
                  options={team.map((user) => ({
                    id: user.id,
                    fullName: user.fullName,
                    employeeId: user.employeeId,
                  }))}
                  value={assignedToIds}
                  onChange={setAssignedToIds}
                  loading={teamQuery.isLoading}
                  placeholder="Select one or more employees"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t px-5 py-4">
              <button
                type="button"
                onClick={close}
                disabled={assign.isPending}
                className="h-9 rounded-lg border px-4 text-sm hover:bg-muted disabled:opacity-60"
              >
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={assign.isPending}
                onClick={() => submit()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium disabled:opacity-60"
              >
                {assign.isPending ? "Assigning…" : "Assign"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
