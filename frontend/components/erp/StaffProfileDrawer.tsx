"use client";

import { motion } from "framer-motion";
import {
  AlignLeft,
  Briefcase,
  Building2,
  CalendarDays,
  FileText,
  HeartHandshake,
  MapPin,
  Phone,
  UserRound,
  X,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { ViewDrawerChrome } from "@/components/erp/ViewDrawerChrome";
import { WriteButton } from "@/components/erp/WriteButton";
import { StatusPill } from "@/components/erp/StatusPill";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { OnboardingDocuments } from "@/components/erp/profile/OnboardingDocuments";
import { downloadFromUrl, openFileInNewTab } from "@/lib/profile";
import { ProfileLetters } from "@/components/erp/profile/ProfileLetters";
import { RequestDocuments } from "@/components/erp/profile/RequestDocuments";
import { SalarySlips } from "@/components/erp/profile/SalarySlips";
import { StaffAssignedAssets } from "@/components/erp/profile/StaffAssignedAssets";
import { ExtendedEmployeeDetails } from "@/components/erp/staff/ExtendedEmployeeDetails";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useCreateLetter, useDeleteLetter, useLetters } from "@/hooks/use-letters";
import { useLeaveBalances } from "@/hooks/use-leave";
import { formatCasualBalance, formatLeaveDays, pickBalance } from "@/lib/leave";
import { cn } from "@/lib/utils";
import {
  EXIT_EMPLOYMENT_STATUSES,
  MARITAL_LABELS,
  REACTIVATE_EMPLOYMENT_STATUSES,
  ROLE_LABELS,
  STAFF_TYPE_LABELS,
  STATUS_LABELS,
  TITLE_LABELS,
  WEEKDAY_LABELS,
  formatStaffCardName,
  formatStaffHeaderName,
  formatYearsOfService,
  getDesignation,
  initials,
  isInactiveStaff,
  type InactiveEmploymentStatus,
  type ReactivateEmploymentStatus,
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
  canReactivate = false,
  deleting = false,
  reactivating = false,
  onEdit,
  onDelete,
  onReactivate,
  onPreviewPhoto,
  onClose,
}: {
  user: UserListItem | null;
  detail?: UserDetail;
  loading: boolean;
  canManage?: boolean;
  /** HR / DI only — restore soft-deleted staff. */
  canReactivate?: boolean;
  deleting?: boolean;
  reactivating?: boolean;
  onEdit?: () => void;
  onDelete?: (status: InactiveEmploymentStatus) => void | Promise<unknown>;
  onReactivate?: (status: ReactivateEmploymentStatus) => void | Promise<unknown>;
  onPreviewPhoto?: () => void;
  onClose: () => void;
}) {
  const cached = useRef<UserListItem | null>(user);
  if (user) cached.current = user;
  const subject = user ?? cached.current;
  const open = Boolean(user);
  const { view } = useDashboardView();
  const actor = useDashboardActor();
  const canViewFull = PRIVILEGED_VIEWS.has(view);
  const leaveQuery = useLeaveBalances(
    canViewFull && subject ? subject.id : null,
    new Date().getFullYear(),
  );
  const annual = pickBalance(leaveQuery.data?.balances, "ANNUAL");
  const casual = pickBalance(leaveQuery.data?.balances, "CASUAL");
  const lettersQuery = useLetters(canViewFull && subject ? subject.id : null);
  const createLetter = useCreateLetter(subject?.id ?? "");
  const deleteLetter = useDeleteLetter(subject?.id ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteStatus, setDeleteStatus] = useState<InactiveEmploymentStatus>("RESIGNED");
  const [confirmReactivate, setConfirmReactivate] = useState(false);
  const [reactivateStatus, setReactivateStatus] =
    useState<ReactivateEmploymentStatus>("PERMANENT");
  if (!subject) return null;
  const profile = detail ?? subject;
  const deleted = isInactiveStaff(profile);

  return (
    <>
      <ViewDrawerChrome
        open={open}
        onClose={onClose}
        panelClassName="max-w-xl overflow-hidden border-border bg-background"
        backdropClassName="bg-navy/30 backdrop-blur-sm dark:bg-black/55"
      >
        <DrawerHero
          profile={profile}
          detail={detail}
          deleted={deleted}
          onClose={onClose}
          onPreviewPhoto={onPreviewPhoto}
        />

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {loading && !detail ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-28 animate-pulse rounded-2xl bg-muted" />
              ))}
            </div>
          ) : (
            <>
              {detail?.bio?.trim() ? (
                <Section icon={AlignLeft} title="About">
                  <p className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-700 [overflow-wrap:anywhere] dark:text-slate-300">
                    {detail.bio.trim()}
                  </p>
                </Section>
              ) : null}

              <Section icon={UserRound} title="Personal info">
                <FieldGrid>
                  <Field label="Title" value={profile.title ? TITLE_LABELS[profile.title] : "Not provided"} />
                  <Field label="Staff ID" value={profile.employeeId ?? "Not provided"} />
                  <Field label="Full Name" value={profile.fullName} />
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
                  <Field label="Official Phone" value={profile.phone ?? "Not provided"} />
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
                  <Field
                    label="Years of service"
                    value={formatYearsOfService(profile.joinedAt) ?? "Not provided"}
                  />
                  <Field
                    label="Supervisor"
                    value={
                      detail?.supervisor
                        ? formatStaffCardName(detail.supervisor)
                        : "Not assigned"
                    }
                  />
                  <Field label="Department" value={profile.department?.name ?? "Unassigned"} />
                  {canViewFull && detail?.probationEndDate && (
                    <Field label="Probation ends" value={formatDate(detail.probationEndDate)} />
                  )}
                </FieldGrid>
              </Section>

              <Section icon={CalendarDays} title="Work schedule">
                <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-border">
                  <table className="w-full min-w-[280px] font-sans text-sm text-slate-700 dark:text-slate-300">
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

              {(canViewFull || view === "COO" || view === "HOD") && (
                <StaffAssignedAssets userId={profile.id} enabled={open} />
              )}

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

                  {detail && <ExtendedEmployeeDetails user={detail} variant="drawer" />}

                  <Section icon={Building2} title="Leave summary">
                    <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
                      <LeaveCard
                        label="Annual leave"
                        used={annual?.used ?? 0}
                        total={annual?.entitled ?? 0}
                      />
                      <LeaveCard
                        label="Casual leave"
                        used={casual?.used ?? 0}
                        total={casual?.entitled ?? 0}
                        remainingLabel={formatCasualBalance(
                          Math.max(0, (casual?.entitled ?? 0) - (casual?.used ?? 0)),
                        )}
                        totalLabel={formatLeaveDays(casual?.entitled ?? 0)}
                      />
                    </div>
                  </Section>

                  {(detail?.cvUrl || (detail?.employeeDocuments?.length ?? 0) > 0) && (
                    <Section icon={FileText} title="Documents">
                      {detail?.cvUrl && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              openFileInNewTab(
                                detail.cvUrl!,
                                detail.cvFileName || "cv.pdf",
                              )
                            }
                            className="btn-primary inline-flex h-9 items-center rounded-lg px-3.5 font-sans text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                          >
                            View CV
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadFromUrl(
                                detail.cvUrl!,
                                detail.cvFileName || "cv.pdf",
                              )
                            }
                            className="btn-outline inline-flex h-9 items-center rounded-lg px-3.5 font-sans text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                          >
                            Download CV
                          </button>
                        </div>
                      )}
                      <OnboardingDocuments
                        documents={detail?.employeeDocuments}
                        excludeCv={Boolean(detail?.cvUrl)}
                      />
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

                  {(view === "HR" ||
                    (view === "DI" &&
                      actor.user?.email?.trim().toLowerCase() === "it@scot.lk")) &&
                  actor.user?.id ? (
                    <RequestDocuments
                      userId={profile.id}
                      actorId={actor.user.id}
                      actorRole={actor.user.role}
                    />
                  ) : null}

                  {(view === "HR" ||
                    (view === "DI" &&
                      actor.user?.email?.trim().toLowerCase() === "it@scot.lk")) &&
                    actor.user?.id && (
                      <SalarySlips
                        user={profile}
                        actorId={actor.user.id}
                        actorRole={actor.user.role}
                        canUpload={view === "HR"}
                      />
                    )}
                </>
              )}
            </>
          )}
        </div>

        <div className="shrink-0 space-y-2 border-t border-border bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:bg-card">
          {deleted && !canReactivate && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-center font-sans text-xs text-slate-500 dark:border-border dark:bg-muted/40 dark:text-slate-400">
              Deleted staff are view-only.
            </p>
          )}
          {deleted && canReactivate && onReactivate && (
            <button
              type="button"
              disabled={reactivating}
              onClick={() => {
                setReactivateStatus("PERMANENT");
                setConfirmReactivate(true);
              }}
              className="btn-primary h-10 w-full rounded-lg text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {reactivating ? "Reactivating…" : "Reactivate"}
            </button>
          )}
          {canManage && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="btn-primary h-10 w-full rounded-lg text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              Edit staff
            </button>
          )}
          {canManage && onDelete && (
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                setDeleteStatus("RESIGNED");
                setConfirmDelete(true);
              }}
              className="h-10 w-full rounded-lg border border-rose-200 bg-rose-50 text-sm font-medium text-rose-700 transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 cursor-pointer"
            >
              Delete staff
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="btn-outline h-10 w-full rounded-lg text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            Close
          </button>
        </div>
      </ViewDrawerChrome>

      <AlertDialog open={confirmDelete && open} onOpenChange={setConfirmDelete}>
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this staff member?</AlertDialogTitle>
            <AlertDialogDescription>
              Choose the status to apply to {formatStaffCardName(profile)}. They will be marked as{" "}
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {STATUS_LABELS[deleteStatus].toLowerCase()}
              </span>{" "}
              and hidden from the active directory. This does not permanently erase their record.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-1" role="radiogroup" aria-label="Exit status">
            {EXIT_EMPLOYMENT_STATUSES.map((option) => {
              const selected = deleteStatus === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={deleting}
                  onClick={() => setDeleteStatus(option)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition-colors cursor-pointer disabled:opacity-50",
                    selected
                      ? "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                      : "border-slate-200/80 bg-white/80 text-slate-700 hover:bg-slate-50 dark:border-border dark:bg-card/80 dark:text-slate-300 dark:hover:bg-muted/40",
                  )}
                >
                  <span>{STATUS_LABELS[option]}</span>
                  <span
                    className={cn(
                      "flex size-4 items-center justify-center rounded-full border transition-colors",
                      selected
                        ? "border-rose-600 bg-rose-600 dark:border-rose-400 dark:bg-rose-400"
                        : "border-slate-300 dark:border-slate-600",
                    )}
                  >
                    {selected && (
                      <span className="size-1.5 rounded-full bg-white dark:bg-slate-950" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <WriteButton
              type="button"
              pending={deleting}
              className={cn(buttonVariants(), "bg-rose-600 text-white hover:bg-rose-700 cursor-pointer")}
              onClick={() =>
                (async () => {
                  try {
                    await onDelete?.(deleteStatus);
                  } catch {
                    // Mutation onError already toasts (e.g. ApiError).
                  } finally {
                    setConfirmDelete(false);
                  }
                })()
              }
            >
              {deleting ? "Removing…" : `Mark as ${STATUS_LABELS[deleteStatus]}`}
            </WriteButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmReactivate && open} onOpenChange={setConfirmReactivate}>
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Reactivate this staff member?</AlertDialogTitle>
            <AlertDialogDescription>
              Choose the status to apply to {formatStaffCardName(profile)}. They will be restored
              as{" "}
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {STATUS_LABELS[reactivateStatus].toLowerCase()}
              </span>
              . Role limits will still apply.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-1" role="radiogroup" aria-label="Active status">
            {REACTIVATE_EMPLOYMENT_STATUSES.map((option) => {
              const selected = reactivateStatus === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={reactivating}
                  onClick={() => setReactivateStatus(option)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition-colors cursor-pointer disabled:opacity-50",
                    selected
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                      : "border-slate-200/80 bg-white/80 text-slate-700 hover:bg-slate-50 dark:border-border dark:bg-card/80 dark:text-slate-300 dark:hover:bg-muted/40",
                  )}
                >
                  <span>{STATUS_LABELS[option]}</span>
                  <span
                    className={cn(
                      "flex size-4 items-center justify-center rounded-full border transition-colors",
                      selected
                        ? "border-emerald-600 bg-emerald-600 dark:border-emerald-400 dark:bg-emerald-400"
                        : "border-slate-300 dark:border-slate-600",
                    )}
                  >
                    {selected && (
                      <span className="size-1.5 rounded-full bg-white dark:bg-slate-950" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <WriteButton
              type="button"
              pending={reactivating}
              className={cn(buttonVariants(), "cursor-pointer")}
              onClick={() =>
                (async () => {
                  try {
                    await onReactivate?.(reactivateStatus);
                  } catch {
                    // Mutation onError already toasts role-limit / API errors.
                  } finally {
                    setConfirmReactivate(false);
                  }
                })()
              }
            >
              {reactivating ? "Reactivating…" : `Reactivate as ${STATUS_LABELS[reactivateStatus]}`}
            </WriteButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function DrawerHero({
  profile,
  detail,
  deleted = false,
  onClose,
  onPreviewPhoto,
}: {
  profile: UserListItem;
  detail?: UserDetail;
  deleted?: boolean;
  onClose: () => void;
  onPreviewPhoto?: () => void;
}) {
  const designation = getDesignation(profile);
  const headerName = formatStaffHeaderName(profile);
  const bannerUrl = detail?.bannerImageUrl;
  const photoUrl = detail?.profileImageUrl ?? profile.profileImageUrl;

  return (
    <div className="relative min-h-52 shrink-0 overflow-hidden sm:min-h-64">
      <div className="pointer-events-none absolute inset-0">
        {bannerUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bannerUrl} alt="" className="size-full object-cover object-center" />
        ) : (
          <div className="size-full bg-gradient-navy">
            <div className="size-full bg-gradient-to-br from-gold/25 via-transparent to-steel/40" />
          </div>
        )}
      </div>
      <div className="pointer-events-none absolute inset-0 bg-navy/35 dark:bg-black/40" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy via-navy/55 to-navy/10 dark:from-black dark:via-black/60 dark:to-black/15" />

      <button
        type="button"
        onClick={onClose}
        className="absolute top-3 right-3 z-20 grid size-9 place-items-center rounded-full border border-white/20 bg-navy/55 text-white backdrop-blur-md transition-all hover:scale-[1.04] hover:bg-navy/75 active:scale-[0.96] dark:bg-black/55 cursor-pointer"
        aria-label="Close profile"
      >
        <X className="size-4" />
      </button>

      <div className="relative z-10 flex min-h-52 flex-col justify-end px-4 pt-16 pb-4 sm:min-h-64 sm:px-5 sm:pt-20 sm:pb-5">
        <div className="flex items-start gap-3 sm:items-end sm:gap-4">
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            onClick={onPreviewPhoto}
            className="relative size-16 shrink-0 sm:size-20 cursor-pointer"
            aria-label={`Preview photo of ${formatStaffCardName(profile)}`}
          >
            <div className="size-full overflow-hidden rounded-2xl border-2 border-white/90 bg-navy shadow-lg ring-2 ring-gold transition-transform hover:scale-[1.03] dark:border-white/80">
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photoUrl}
                  alt={formatStaffCardName(profile)}
                  className="size-full object-cover"
                />
              ) : (
                <div className="grid size-full place-items-center bg-gradient-navy font-sans text-lg font-bold text-gold sm:text-xl">
                  {initials(formatStaffCardName(profile))}
                </div>
              )}
            </div>
          </motion.button>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.05, ease: "easeOut" }}
            className="min-w-0 flex-1 pb-0.5 pr-8 text-white"
          >
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-sans text-[10px] font-medium tracking-wider text-gold uppercase sm:text-[11px]">
                Staff profile
              </p>
              {deleted && (
                <span className="inline-flex rounded-full border border-rose-200/80 bg-rose-50/95 px-2.5 py-0.5 text-[10px] font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/80 dark:text-rose-300">
                  Deleted
                </span>
              )}
            </div>
            <h2
              className={`mt-0.5 font-sans text-lg font-bold tracking-tight sm:text-xl ${
                deleted ? "text-white/70 line-through" : ""
              }`}
            >
              {headerName}
            </h2>
            <p className="mt-0.5 font-sans text-sm text-white/85">{designation}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-sans text-xs text-white/75">
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <MapPin className="size-3.5 shrink-0" />
                <span className="truncate">{profile.department?.name ?? "Unassigned"}</span>
              </span>
              {profile.employeeId ? (
                <>
                  <span className="hidden opacity-60 sm:inline">·</span>
                  <span className="tabular-nums">{profile.employeeId}</span>
                </>
              ) : null}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <StatusPill status={STATUS_LABELS[profile.status]} />
              <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                {ROLE_LABELS[profile.role]}
              </span>
              <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                {STAFF_TYPE_LABELS[profile.staffType]}
              </span>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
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
    <div className={cn("min-w-0", wide && "sm:col-span-2")}>
      <div className="font-sans text-[11px] tracking-wide text-slate-500 uppercase dark:text-slate-400">
        {label}
      </div>
      <div className="mt-0.5 break-words [overflow-wrap:anywhere] font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
        {value}
      </div>
    </div>
  );
}

function LeaveCard({
  label,
  used,
  total,
  remainingLabel,
  totalLabel,
}: {
  label: string;
  used: number;
  total: number;
  remainingLabel?: string;
  totalLabel?: string;
}) {
  const remaining = Math.max(0, total - used);
  const pct = total > 0 ? Math.min(100, Math.round((remaining / total) * 100)) : 0;
  return (
    <div className="rounded-xl border border-slate-200/80 bg-muted/40 p-3 dark:border-border">
      <div className="font-sans text-xs text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-1 font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
        {remainingLabel ?? remaining}
        <span className="ml-1 text-xs font-medium text-slate-500 dark:text-slate-400">
          / {totalLabel ?? `${total} days`}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div className="h-full rounded-full bg-gold" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
