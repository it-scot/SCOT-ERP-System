"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Building2, Mail, Users } from "lucide-react";
import { StaffAvatar } from "@/components/erp/staff/StaffAvatar";
import { ROLE_LABELS, type Role, type UserListItem } from "@/lib/users";
import { cn } from "@/lib/utils";

const roleBadge: Record<Role, string> = {
  EMPLOYEE:
    "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  HOD: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  HR: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  ADMIN_LOGISTICS:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  DI: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  COO: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800",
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
          Try a different name, email, or department.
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
      className="group rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm backdrop-blur-md transition-shadow duration-300 hover:shadow-md cursor-pointer dark:border-border dark:bg-card/90"
    >
      <div className="flex items-start gap-3">
        <span
          role="presentation"
          onClick={(event) => {
            event.stopPropagation();
            onPreview(user);
          }}
          className="shrink-0 rounded-full ring-offset-background transition-transform hover:scale-[1.04] cursor-pointer"
          aria-label={`Preview photo of ${user.fullName}`}
        >
          <StaffAvatar
            name={user.fullName}
            imageUrl={user.profileImageUrl}
            size="md"
            alt=""
          />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-sans text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {user.fullName}
              </p>
              <p className="mt-0.5 truncate font-sans text-xs text-slate-500 dark:text-slate-400">
                {user.employeeId ?? "No staff ID"}
              </p>
            </div>
            <span
              className={cn(
                "inline-flex shrink-0 rounded-full border px-3 py-1 text-xs font-medium",
                roleBadge[user.role],
              )}
            >
              {ROLE_LABELS[user.role]}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-border/60">
        <p className="flex min-w-0 items-center gap-2 font-sans text-xs text-slate-600 dark:text-slate-300">
          <Building2 className="size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
          <span className="truncate">{user.department?.name ?? "Unassigned"}</span>
        </p>
        <p className="flex min-w-0 items-center gap-2 font-sans text-xs text-slate-600 dark:text-slate-300">
          <Mail className="size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
          <span className="truncate">{user.email}</span>
        </p>
      </div>
    </motion.div>
  );
}
