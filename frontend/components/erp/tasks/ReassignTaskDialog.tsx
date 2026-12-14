"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { EmployeeMultiSelect } from "@/components/erp/tasks/EmployeeMultiSelect";
import { useReassignTask } from "@/hooks/use-tasks";
import { useUsers } from "@/hooks/use-users";
import { resolveGroupAssignees, type TeamTask } from "@/lib/tasks";
import { formatStaffCardName, isInactiveStaff } from "@/lib/users";

export function ReassignTaskDialog({
  open,
  task,
  actorUserId,
  departmentId,
  onClose,
}: {
  open: boolean;
  task: TeamTask;
  actorUserId: string;
  departmentId: string | null;
  onClose: () => void;
}) {
  const reassign = useReassignTask(actorUserId);
  const teamQuery = useUsers(departmentId ? { departmentId } : undefined);
  const groupMemberIds = useMemo(
    () => new Set(resolveGroupAssignees(task).map((row) => row.assignedTo.id)),
    [task],
  );
  const team = useMemo(
    () =>
      (teamQuery.data ?? []).filter(
        (user) =>
          user.id !== actorUserId &&
          !groupMemberIds.has(user.id) &&
          !isInactiveStaff(user),
      ),
    [actorUserId, groupMemberIds, teamQuery.data],
  );
  const [assignedToIds, setAssignedToIds] = useState<string[]>([]);

  const close = () => {
    if (reassign.isPending) return;
    setAssignedToIds([]);
    onClose();
  };

  const submit = async () => {
    if (assignedToIds.length === 0) {
      toast.error("Select at least one employee");
      return;
    }
    try {
      await reassign.mutateAsync({ id: task.id, assignedToIds });
      setAssignedToIds([]);
      onClose();
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[90] grid place-items-end bg-navy/40 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-labelledby="reassign-task-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            className="flex w-full max-w-md flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:rounded-2xl"
          >
            <MobileSheetHandle />
            <div className="flex items-center justify-between border-b px-5 py-4">
              <div>
                <h2
                  id="reassign-task-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  Reassign task
                </h2>
                <p className="mt-0.5 font-sans text-xs text-slate-500">
                  Currently: {formatStaffCardName(task.assignedTo)}
                </p>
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
            <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">New employees</span>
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
                {assignedToIds.length > 1 ? (
                  <p className="font-sans text-[11px] text-slate-500">
                    Creates a separate assignment for each selected employee in this task
                    group.
                  </p>
                ) : null}
              </label>
            </div>
            <div className="flex flex-col gap-2 border-t border-slate-200/80 bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-700 sm:flex-row sm:justify-end sm:gap-2 sm:px-5 sm:pb-3 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
              <button
                type="button"
                onClick={close}
                disabled={reassign.isPending}
                className="h-9 rounded-lg border px-4 text-sm hover:bg-muted disabled:opacity-60"
              >
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={reassign.isPending}
                onClick={() => submit()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium disabled:opacity-60"
              >
                {reassign.isPending
                  ? "Reassigning…"
                  : assignedToIds.length > 1
                    ? `Reassign to ${assignedToIds.length}`
                    : "Reassign"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
