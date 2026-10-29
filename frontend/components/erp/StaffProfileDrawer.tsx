"use client";

import { motion } from "framer-motion";
import {
  Briefcase,
  Building2,
  CalendarDays,
  FileText,
  HeartHandshake,
  Phone,
  UserRound,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { StatusPill } from "@/components/erp/StatusPill";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { ProfileLetters } from "@/components/erp/profile/ProfileLetters";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useCreateLetter, useDeleteLetter, useLetters } from "@/hooks/use-letters";
import { useLeaveBalances } from "@/hooks/use-leave";
import { pickBalance } from "@/lib/leave";
import {
  MARITAL_LABELS,
  ROLE_LABELS,
  STAFF_TYPE_LABELS,
  STATUS_LABELS,
  TITLE_LABELS,
  WEEKDAY_LABELS,
  getDesignation,
  initials,
  type UserDetail,
  type UserListItem,
} from "@/lib/users";

const PRIVILEGED_VIEWS = new Set(["HR", "ADMIN_LOGISTICS", "DI"]);

function formatDate(value?: string | null) {
  if (!value) return "Not provided";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not provided";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function StaffProfileDrawer({
  user,
  detail,
  loading,
  canManage = false,
  onEdit,
  onClose,
}: {
  user: UserListItem;
  detail?: UserDetail;
  loading: boolean;
  canManage?: boolean;
  onEdit?: () => void;
  onClose: () => void;
}) {
  const { view } = useDashboardView();
  const actor = useDashboardActor();
  const canViewFull = PRIVILEGED_VIEWS.has(view);
  const profile = detail ?? user;
  const designation = getDesignation(profile);
  const leaveQuery = useLeaveBalances(
    canViewFull ? user.id : null,
    new Date().getFullYear(),
  );
  const annual = pickBalance(leaveQuery.data?.balances, "ANNUAL");
  const casual = pickBalance(leaveQuery.data?.balances, "CASUAL");
  const lettersQuery = useLetters(canManage ? user.id : null);
  const createLetter = useCreateLetter(user.id);
  const deleteLetter = useDeleteLetter(user.id);

  return (
    <>
      <motion.div
        className="fixed inset-0 z-[60] bg-navy/30 backdrop-blur-sm dark:bg-black/55"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          if (document.querySelector('[role="dialog"][data-state="open"]')) return;
          onClose();
        }}
      />
      <motion.aside
        className="fixed inset-y-0 right-0 z-[70] flex h-dvh w-full max-w-xl flex-col overflow-hidden border-l border-border bg-background shadow-2xl"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 300, damping: 34 }}
      >
        <div className="shrink-0 bg-gradient-navy p-6 text-navy-foreground">
          <button
            type="button"
            onClick={onClose}
            className="float-right grid size-8 place-items-center rounded-md hover:bg-navy-foreground/10"
            aria-label="Close profile"
          >
            <X className="size-4" />
          </button>
          <div className="flex items-start gap-4">
            <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-gold text-xl font-semibold text-gold-foreground">
              {initials(profile.fullName)}
            </div>
            <div className="min-w-0">
              <p className="font-sans text-xs tracking-wider uppercase opacity-70">Staff profile</p>
              <h2 className="mt-1 font-sans text-xl font-bold tracking-tight">{profile.fullName}</h2>
              <p className="mt-1 text-sm opacity-80">{designation}</p>
              <p className="text-xs opacity-70">{profile.department?.name ?? "Unassigned"}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <StatusPill status={STATUS_LABELS[profile.status]} />
                <span className="inline-flex rounded-full border border-navy-foreground/20 bg-navy-foreground/10 px-3 py-1 text-xs font-medium">
                  {ROLE_LABELS[profile.role]}
                </span>
                <span className="inline-flex rounded-full border border-navy-foreground/20 bg-navy-foreground/10 px-3 py-1 text-xs font-medium">
                  {STAFF_TYPE_LABELS[profile.staffType]}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {loading && !detail ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-28 animate-pulse rounded-2xl bg-muted" />
              ))}
            </div>
          ) : (
            <>
              <Section icon={UserRound} title="Personal info">
                <FieldGrid>
                  <Field label="Title" value={profile.title ? TITLE_LABELS[profile.title] : "Not provided"} />
                  <Field label="Staff ID" value={profile.employeeId ?? "Not provided"} />
                  <Field label="Date of birth" value={formatDate(detail?.dateOfBirth)} />
                  <Field
                    label="Marital status"
                    value={detail?.maritalStatus ? MARITAL_LABELS[detail.maritalStatus] : "Not provided"}
                  />
                  {canViewFull && <Field label="NIC" value={detail?.nic ?? "Not provided"} />}
                  {canViewFull && (
                    <Field label="Address" value={detail?.address ?? "Not provided"} wide />
                  )}
                </FieldGrid>
              </Section>

              <Section icon={Phone} title="Contact">
                <FieldGrid>
                  <Field label="Official email" value={profile.email} />
                  <Field label="Contact number" value={profile.phone ?? "Not provided"} />
                  {canViewFull && (
                    <Field label="Personal email" value={detail?.personalEmail ?? "Not provided"} wide />
                  )}
                </FieldGrid>
              </Section>

              <Section icon={Briefcase} title="Employment">
                <FieldGrid>
                  <Field label="User role" value={ROLE_LABELS[profile.role]} />
                  <Field label="Status" value={STATUS_LABELS[profile.status]} />
                  <Field label="Date joined" value={formatDate(profile.joinedAt)} />
                  <Field label="Supervisor" value={detail?.supervisor?.fullName ?? "Not assigned"} />
                  <Field label="Department" value={profile.department?.name ?? "Unassigned"} />
                  {canViewFull && detail?.probationEndDate && (
                    <Field label="Probation ends" value={formatDate(detail.probationEndDate)} />
                  )}
                </FieldGrid>
              </Section>

              {canViewFull && (
                <>
                  <Section icon={HeartHandshake} title="Emergency contact">
                    <FieldGrid>
                      <Field label="Name" value={detail?.emergencyContactName ?? "Not provided"} />
                      <Field
                        label="Relationship"
                        value={detail?.emergencyContactRelationship ?? "Not provided"}
                      />
                      <Field label="Phone" value={detail?.emergencyContactPhone ?? "Not provided"} />
                      <Field
                        label="Address"
                        value={detail?.emergencyContactAddress ?? "Not provided"}
                        wide
                      />
                    </FieldGrid>
                  </Section>

                  <Section icon={CalendarDays} title="Work schedule">
                    <div className="overflow-hidden rounded-xl border border-slate-200/80 dark:border-border">
                      <table className="w-full font-sans text-sm text-slate-700 dark:text-slate-300">
                        <thead className="bg-muted/60 text-left text-[11px] tracking-wider text-slate-500 uppercase dark:text-slate-400">
                          <tr>
                            <th className="px-3 py-2 font-medium">Day</th>
                            <th className="px-3 py-2 font-medium">Hours</th>
                            <th className="px-3 py-2 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(detail?.workSchedules ?? []).map((row) => (
                            <tr key={row.id} className="border-t border-slate-200/80 dark:border-border">
                              <td className="px-3 py-2">{WEEKDAY_LABELS[row.dayOfWeek] ?? row.dayOfWeek}</td>
                              <td className="px-3 py-2 tabular-nums">
                                {row.isWorking ? `${row.startTime} – ${row.endTime}` : "—"}
                              </td>
                              <td className="px-3 py-2">
                                {row.isWorking ? (
                                  <StatusPill status="Active" />
                                ) : (
                                  <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
                                    Off
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                          {!detail?.workSchedules?.length && (
                            <tr>
                              <td colSpan={3} className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                                No schedule on file
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </Section>

                  <Section icon={Building2} title="Leave summary">
                    <div className="grid grid-cols-2 gap-3">
                      <LeaveCard
                        label="Annual leave"
                        used={annual?.used ?? 0}
                        total={annual?.entitled ?? 0}
                      />
                      <LeaveCard
                        label="Casual leave"
                        used={casual?.used ?? 0}
                        total={casual?.entitled ?? 0}
                      />
                    </div>
                  </Section>

                  {detail?.cvUrl && (
                    <Section icon={FileText} title="Documents">
                      <a
                        href={detail.cvUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-10 items-center rounded-lg bg-steel px-4 font-sans text-sm font-medium text-primary-foreground transition-all hover:scale-[1.02] active:scale-[0.98] dark:bg-primary"
                      >
                        Open CV
                      </a>
                    </Section>
                  )}

                  <ProfileLetters
                    user={profile}
                    letters={lettersQuery.data ?? []}
                    loading={lettersQuery.isLoading}
                    canUpload={canManage && Boolean(actor.user?.id)}
                    actorView={view}
                    uploaderId={actor.user?.id}
                    uploading={createLetter.isPending}
                    onUpload={(payload) => createLetter.mutateAsync(payload)}
                    deleting={deleteLetter.isPending}
                    onDelete={(letter) =>
                      deleteLetter.mutateAsync({ id: letter.id, actorRole: view })
                    }
                  />
                </>
              )}
            </>
          )}
        </div>

        <div className="shrink-0 space-y-2 border-t border-border bg-white p-4 dark:bg-card">
          {canManage && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="h-10 w-full rounded-lg bg-[#071b3c] text-sm font-medium text-white transition-all hover:scale-[1.02] active:scale-[0.98] dark:bg-primary"
            >
              Edit staff
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-10 w-full rounded-lg border border-slate-200/80 text-sm font-medium transition-all hover:scale-[1.02] hover:bg-muted active:scale-[0.98] dark:border-border"
          >
            Close
          </button>
        </div>
      </motion.aside>
    </>
  );
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof UserRound;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
      <div className="mb-3 flex items-center gap-2">
        <span className="grid size-8 place-items-center rounded-lg bg-accent text-steel dark:text-primary">
          <Icon className="size-4" />
        </span>
        <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h3>
      </div>
      {children}
    </section>
  );
}

function FieldGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2">{children}</div>;
}

function Field({
  label,
  value,
  wide,
}: {
  label: string;
  value: string;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <div className="font-sans text-[11px] tracking-wide text-slate-500 uppercase dark:text-slate-400">
        {label}
      </div>
      <div className="mt-0.5 font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
        {value}
      </div>
    </div>
  );
}

function LeaveCard({ label, used, total }: { label: string; used: number; total: number }) {
  const remaining = Math.max(0, total - used);
  const pct = total > 0 ? Math.min(100, Math.round((remaining / total) * 100)) : 0;
  return (
    <div className="rounded-xl border border-slate-200/80 bg-muted/40 p-3 dark:border-border">
      <div className="font-sans text-xs text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-1 font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
        {remaining}
        <span className="ml-1 text-xs font-medium text-slate-500 dark:text-slate-400">/ {total} days</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div className="h-full rounded-full bg-gold" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
