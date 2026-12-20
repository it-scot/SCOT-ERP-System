"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Building2, Mail, Users } from "lucide-react";
import { StaffAvatar } from "@/components/erp/staff/StaffAvatar";
import {
  formatStaffCardName,
  isInactiveStaff,
  ROLE_LABELS,
  STATUS_LABELS,
  type EmploymentStatus,
  type Role,
  type UserListItem,
} from "@/lib/users";
import { cn } from "@/lib/utils";

const roleBadge: Record<Role, string> = {
  EMPLOYEE:
    "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  HOD: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  DEPUTY_HOD:
    "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800",
  HR: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  ADMIN_LOGISTICS:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  DI: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  COO: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800",
  CEO: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800",
  CFO: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  CAO: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
};

const statusBadge: Record<EmploymentStatus, string> = {
  PERMANENT:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  PROBATION:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  CONTRACT:
    "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
  INTERN:
    "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  TRAINEE:
    "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
  ACTIVE:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  ON_LEAVE:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  RESIGNED:
    "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900",
  TERMINATED:
    "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900",
  DISMISSED:
    "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900",
};

export function StaffCards({
  users,
  onOpen,
  onPreview,
}: {
  users: UserListItem[];
  onOpen: (user: UserListItem) => void;
  onPreview: (user: UserListItem) => void;
}) {
  if (users.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 p-12 text-center">
        <Users className="size-8 text-slate-400 dark:text-slate-500" />
        <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-300">
          No staff found
        </p>
        <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
          Try a different name, email, department, or status.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
      <AnimatePresence mode="popLayout">
        {users.map((user, index) => (
          <StaffCard
            key={user.id}
            user={user}
            index={index}
            onOpen={onOpen}
            onPreview={onPreview}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}

function StaffCard({
  user,
  index,
  onOpen,
  onPreview,
}: {
  user: UserListItem;
  index: number;
  onOpen: (user: UserListItem) => void;
  onPreview: (user: UserListItem) => void;
}) {
  const displayName = formatStaffCardName(user);
  const deleted = isInactiveStaff(user);
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ delay: Math.min(index * 0.035, 0.28), duration: 0.28 }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      role="button"
      tabIndex={0}
      onClick={() => onOpen(user)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(user);
        }
      }}
      className={cn(
        "group min-w-0 overflow-hidden rounded-2xl border p-4 text-left shadow-sm backdrop-blur-md transition-shadow duration-300 hover:shadow-md cursor-pointer",
        deleted
          ? "border-dashed border-slate-300/90 bg-slate-100/70 opacity-80 dark:border-border dark:bg-muted/40"
          : "border-slate-200/80 bg-white/90 dark:border-border dark:bg-card/90",
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          role="presentation"
          onClick={(event) => {
            event.stopPropagation();
            onPreview(user);
          }}
          className={cn(
            "shrink-0 rounded-full ring-offset-background transition-transform hover:scale-[1.04] cursor-pointer",
            deleted && "grayscale",
          )}
          aria-label={`Preview photo of ${displayName}`}
        >
          <StaffAvatar
            name={displayName}
            imageUrl={user.profileImageUrl}
            size="md"
            alt=""
          />
        </span>

        {/* Mobile: stacked name → badges (avoids role colliding with name) */}
        <div className="min-w-0 flex-1 space-y-2 sm:hidden">
          <div className="min-w-0 space-y-0.5">
            <p
              className={cn(
                "break-words font-sans text-sm font-semibold leading-snug tracking-tight [overflow-wrap:anywhere]",
                deleted
                  ? "text-slate-500 line-through dark:text-slate-400"
                  : "text-slate-900 dark:text-slate-100",
              )}
            >
              {displayName}
            </p>
            <p className="truncate font-sans text-xs text-slate-500 dark:text-slate-400">
              {user.employeeId ?? "No staff ID"}
            </p>
          </div>
          <div className="flex min-w-0 flex-wrap gap-1.5">
            <StatusBadges deleted={deleted} role={user.role} status={user.status} compact />
          </div>
        </div>

        {/* Desktop: original name left / role & status badges right */}
        <div className="hidden min-w-0 flex-1 sm:block">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p
                className={cn(
                  "truncate font-sans text-sm font-semibold tracking-tight",
                  deleted
                    ? "text-slate-500 line-through dark:text-slate-400"
                    : "text-slate-900 dark:text-slate-100",
                )}
              >
                {displayName}
              </p>
              <p className="mt-0.5 truncate font-sans text-xs text-slate-500 dark:text-slate-400">
                {user.employeeId ?? "No staff ID"}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <StatusBadges deleted={deleted} role={user.role} status={user.status} />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-border/60">
        <p className="flex min-w-0 items-start gap-2 font-sans text-xs text-slate-600 sm:items-center dark:text-slate-300">
          <Building2 className="mt-0.5 size-3.5 shrink-0 text-slate-400 sm:mt-0 dark:text-slate-500" />
          <span className="min-w-0 break-words [overflow-wrap:anywhere] sm:truncate sm:break-normal">
            {user.department?.name ?? "Unassigned"}
          </span>
        </p>
        <p className="flex min-w-0 items-start gap-2 font-sans text-xs text-slate-600 sm:items-center dark:text-slate-300">
          <Mail className="mt-0.5 size-3.5 shrink-0 text-slate-400 sm:mt-0 dark:text-slate-500" />
          <span className="min-w-0 break-all [overflow-wrap:anywhere] sm:truncate sm:break-normal">
            {user.email}
          </span>
        </p>
      </div>
    </motion.div>
  );
}

function StatusBadges({
  deleted,
  role,
  status,
  compact = false,
}: {
  deleted: boolean;
  role: Role;
  status: EmploymentStatus;
  compact?: boolean;
}) {
  const pill = compact
    ? "inline-flex max-w-full break-words rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-snug [overflow-wrap:anywhere]"
    : "inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-snug";

  return (
    <>
      <span
        className={cn(
          pill,
          deleted
            ? "border-slate-200 bg-slate-50 text-slate-500 dark:border-border dark:bg-muted/50 dark:text-slate-400"
            : roleBadge[role],
        )}
      >
        {ROLE_LABELS[role]}
      </span>
      <span className={cn(pill, statusBadge[status])}>
        {STATUS_LABELS[status] ?? status}
      </span>
    </>
  );
}
