"use client";

import { motion } from "framer-motion";
import { copyTextToClipboard } from "@/lib/clipboard";
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  HeartHandshake,
  Landmark,
  Laptop,
  Link2,
  Lock,
  Mail,
  Package,
  Plus,
  Search,
  Trash2,
  UserPlus,
  UserRound,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { WriteButton, useSubmitGuard } from "@/components/erp/WriteButton";
import { OffboardingPanel } from "@/components/erp/onboarding/OffboardingPanel";
import { OnboardingTimeline } from "@/components/erp/onboarding/OnboardingTimeline";
import { StaffFormDialog } from "@/components/erp/staff/StaffFormDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useAutoReadNotifications } from "@/hooks/use-notifications";
import { useAssets } from "@/hooks/use-assets";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  useCancelOnboarding,
  useConfirmOnboarding,
  useCreateOnboardingInvite,
  useDeleteOnboarding,
  useEnrollOnboarding,
  useMarkOnboardingAdminReady,
  useMarkOnboardingItReady,
  useOnboardingDetail,
  useOnboardingList,
  useReleaseOnboardingAsset,
  useUpdateOnboardingJoiningDate,
} from "@/hooks/use-onboarding";
import type { Asset } from "@/lib/assets";
import { colomboDateKey } from "@/lib/bookings";
import { downloadFromUrl, openFileInNewTab } from "@/lib/profile";
import {
  DOCUMENT_KIND_LABELS,
  ONBOARDING_STATUS_LABELS,
  onboardingLink,
  type OnboardingCandidate,
  type OnboardingPreparationItem,
  type OnboardingStatus,
} from "@/lib/onboarding";
import {
  GENDER_LABELS,
  MARITAL_LABELS,
  TITLE_LABELS,
  formatStaffCardName,
} from "@/lib/users";
import { cn } from "@/lib/utils";

const STATUS_CLASS: Record<OnboardingStatus, string> = {
  INVITED:
    "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900",
  SUBMITTED:
    "bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-900",
  CONFIRMED:
    "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900",
  ENROLLED:
    "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900",
  CANCELLED:
    "bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-900",
};

type PrepRow = {
  key: string;
  assetId: string;
  name: string;
  serialNumber: string;
  quantity: string;
};

function makePrepRow(): PrepRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    assetId: "",
    name: "",
    serialNumber: "",
    quantity: "1",
  };
}

export function RecruitmentWorkspace() {
  const { view } = useDashboardView();
  const actor = useDashboardActor();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isHr = view === "HR";
  const isDi = view === "DI";
  const isAdmin = view === "ADMIN_LOGISTICS";
  const hasAccess = isHr || isDi || isAdmin;
  const actorUserId = actor.user?.id ?? null;

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [status, setStatus] = useState("ALL");
  const urlSelectedId = searchParams.get("id");
  const [manualSelectedId, setManualSelectedId] = useState<string | null>(null);
  const [dismissedUrlId, setDismissedUrlId] = useState<string | null>(null);
  const selectedId =
    manualSelectedId ?? (urlSelectedId && urlSelectedId !== dismissedUrlId ? urlSelectedId : null);
  useAutoReadNotifications(
    actorUserId,
    selectedId ? { onboardingCandidateId: selectedId } : null,
  );
  const [inviteOpen, setInviteOpen] = useState(false);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<OnboardingCandidate | null>(null);
  const [editingJoiningDate, setEditingJoiningDate] = useState(false);
  const [nextJoiningDate, setNextJoiningDate] = useState("");

  // Row-by-row preparation state for IT (DI) and Admin & Logistics
  const [scotEmail, setScotEmail] = useState("");
  const [itRows, setItRows] = useState<PrepRow[]>([makePrepRow()]);
  const [adminRows, setAdminRows] = useState<PrepRow[]>([makePrepRow()]);

  const openCandidate = (row: OnboardingCandidate) => {
    setManualSelectedId(row.id);
    setEditingJoiningDate(false);
    setNextJoiningDate(row.joiningDate);
    setScotEmail(row.scotEmail ?? "");
    setItRows([makePrepRow()]);
    setAdminRows([makePrepRow()]);
  };

  const closeCandidate = () => {
    setManualSelectedId(null);
    if (urlSelectedId) setDismissedUrlId(urlSelectedId);
    setEditingJoiningDate(false);
  };

  const listQuery = useOnboardingList(actorUserId, hasAccess ? view : null, {
    search: debouncedSearch || undefined,
    status: isHr ? status : undefined,
  });
  const detailQuery = useOnboardingDetail(selectedId, actorUserId, hasAccess ? view : null);
  const createInvite = useCreateOnboardingInvite();
  const confirm = useConfirmOnboarding();
  const cancel = useCancelOnboarding();
  const deleteRecord = useDeleteOnboarding();
  const updateJoiningDate = useUpdateOnboardingJoiningDate();
  const markItReady = useMarkOnboardingItReady();
  const markAdminReady = useMarkOnboardingAdminReady();
  const enroll = useEnrollOnboarding();
  const releaseAsset = useReleaseOnboardingAsset();

  const itAssetsQuery = useAssets(
    { category: "IT", status: "AVAILABLE" },
    { enabled: isDi && Boolean(selectedId) },
  );
  const nonItAssetsQuery = useAssets(
    { category: "NON_IT", status: "AVAILABLE" },
    { enabled: isAdmin && Boolean(selectedId) },
  );

  const [expectedName, setExpectedName] = useState("");
  const [expectedEmail, setExpectedEmail] = useState("");
  const [joiningDate, setJoiningDate] = useState("");
  const [notes, setNotes] = useState("");
  const inviteGuard = useSubmitGuard(createInvite.isPending);
  const actionGuard = useSubmitGuard(
    confirm.isPending ||
      cancel.isPending ||
      deleteRecord.isPending ||
      updateJoiningDate.isPending ||
      markItReady.isPending ||
      markAdminReady.isPending ||
      releaseAsset.isPending,
  );

  const filtered = useMemo(() => listQuery.data ?? [], [listQuery.data]);
  const selected = detailQuery.data ?? filtered.find((row) => row.id === selectedId) ?? null;
  const todayColombo = colomboDateKey();
  const isJoiningDateToday = Boolean(selected && selected.joiningDate === todayColombo);
  const joiningDatePassed = Boolean(selected && selected.joiningDate < todayColombo);
  const canEnrollNow = Boolean(
    selected &&
      selected.status === "CONFIRMED" &&
      selected.itReadyAt &&
      selected.adminReadyAt &&
      isJoiningDateToday,
  );

  if (!hasAccess) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-8 text-sm text-slate-600 dark:border-border dark:bg-card/90 dark:text-slate-300">
        Onboarding/Offboarding is available to HR, Digital Infrastructure, and Admin &amp; Logistics.
      </div>
    );
  }

  const copyLink = async (token?: string) => {
    if (!token) return;
    const url = onboardingLink(token);
    const copied = await copyTextToClipboard(url);
    if (copied) {
      toast.success("Onboarding link copied");
    } else {
      toast.error("Could not copy the link automatically — copy it from the link box below");
    }
  };

  const handleSubmitItReady = () => {
    if (!selected || !actorUserId) return;
    const cleanedEmail = scotEmail.trim().toLowerCase();
    if (!cleanedEmail || !/^[^\s@]+@scot\.lk$/i.test(cleanedEmail)) {
      toast.error("Enter a valid official @scot.lk email address");
      return;
    }
    const items = itRows
      .map((row) => ({
        ...(row.assetId ? { assetId: row.assetId } : {}),
        name: row.name.trim(),
        ...(row.serialNumber.trim() ? { serialNumber: row.serialNumber.trim() } : {}),
        quantity: Math.max(1, Number.parseInt(row.quantity, 10) || 1),
      }))
      .filter((row) => Boolean(row.name));
    if (items.length === 0) {
      toast.error("Add at least one IT asset row before clicking IT Ready");
      return;
    }

    void actionGuard.run(async () => {
      try {
        await markItReady.mutateAsync({
          id: selected.id,
          scotEmail: cleanedEmail,
          items,
          actorRole: "DI",
          actorUserId,
        });
      } catch {
        // toast handled by mutation
      }
    });
  };

  const handleSubmitAdminReady = () => {
    if (!selected || !actorUserId) return;
    const items = adminRows
      .map((row) => ({
        ...(row.assetId ? { assetId: row.assetId } : {}),
        name: row.name.trim(),
        ...(row.serialNumber.trim() ? { serialNumber: row.serialNumber.trim() } : {}),
        quantity: Math.max(1, Number.parseInt(row.quantity, 10) || 1),
      }))
      .filter((row) => Boolean(row.name));
    if (items.length === 0) {
      toast.error("Add at least one Admin asset row before clicking Admin Ready");
      return;
    }

    void actionGuard.run(async () => {
      try {
        await markAdminReady.mutateAsync({
          id: selected.id,
          items,
          actorRole: "ADMIN_LOGISTICS",
          actorUserId,
        });
      } catch {
        // toast handled by mutation
      }
    });
  };

  const selectedProfile = selected?.profileData ?? {};

  return (
    <div>
      <PageHeader eyebrow="People" title="Onboarding/Offboarding">
        {isHr && (
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="btn-primary inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98]"
          >
            <Plus className="size-4" />
            New onboarding link
          </button>
        )}
      </PageHeader>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, personal email, or SCOT email"
            className="pl-9"
          />
        </div>
        {isHr && (
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="sm:w-48">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              <SelectItem value="INVITED">Invited</SelectItem>
              <SelectItem value="SUBMITTED">Submitted</SelectItem>
              <SelectItem value="CONFIRMED">Confirmed</SelectItem>
              <SelectItem value="ENROLLED">Enrolled</SelectItem>
              <SelectItem value="CANCELLED">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>

      {listQuery.isLoading && (
        <div className="grid gap-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-44 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
          ))}
        </div>
      )}
      {listQuery.isError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          Could not load onboarding records.
        </div>
      )}
      {!listQuery.isLoading && !listQuery.isError && filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-12 text-center dark:border-slate-700 dark:bg-card/70">
          <UserPlus className="mx-auto size-8 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
            {isHr
              ? "No onboarding records yet"
              : isDi
                ? "No upcoming employees waiting for IT preparation"
                : "No upcoming employees waiting for Admin assets"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {isHr
              ? "Create an onboarding link and send it to the new joiner."
              : isDi
                ? "Confirmed candidates appear here so IT can assign @scot.lk email and IT assets."
                : "Confirmed candidates appear here. Admin assets unlock after IT finishes preparation."}
          </p>
        </div>
      )}

      <div className="grid gap-4">
        {filtered.map((row) => {
          const readyForEnrollment =
            row.status === "CONFIRMED" &&
            Boolean(row.itReadyAt) &&
            Boolean(row.adminReadyAt);
          const needsDiAction =
            isDi && row.status === "CONFIRMED" && !row.itReadyAt;
          const needsAdminAction =
            isAdmin &&
            row.status === "CONFIRMED" &&
            Boolean(row.itReadyAt) &&
            !row.adminReadyAt;

          const actionLabel = needsDiAction
            ? "Prepare IT assets"
            : needsAdminAction
              ? "Prepare Admin assets"
              : row.status === "SUBMITTED" && isHr
                ? "Review submission"
                : "Review";

          return (
            <motion.div
              key={row.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm transition-all hover:shadow-md dark:border-border dark:bg-card/90 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-sans text-base font-bold text-slate-900 dark:text-slate-100">
                      {row.displayName}
                    </p>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                        STATUS_CLASS[row.status],
                      )}
                    >
                      {ONBOARDING_STATUS_LABELS[row.status]}
                    </span>
                    {row.scotEmail && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-navy/8 px-2.5 py-0.5 font-mono text-[11px] font-medium text-steel dark:bg-primary/15 dark:text-primary">
                        <Mail className="size-3" />
                        {row.scotEmail}
                      </span>
                    )}
                    {isHr && readyForEnrollment && row.joiningDate === todayColombo && (
                      <span className="rounded-full bg-gold/25 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-gold">
                        Ready to enroll today
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Joining <span className="font-semibold text-slate-700 dark:text-slate-200">{row.joiningDate}</span>
                    {row.profileData?.personalEmail || row.expectedEmail
                      ? ` · ${row.profileData?.personalEmail ?? row.expectedEmail}`
                      : ""}
                    {row.profileData?.phone ? ` · ${row.profileData.phone}` : ""}
                    {` · ${row.documentCount} document${row.documentCount === 1 ? "" : "s"}`}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openCandidate(row)}
                    className={cn(
                      "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-all hover:scale-[1.02] active:scale-[0.98]",
                      needsDiAction ||
                        needsAdminAction ||
                        (row.status === "SUBMITTED" && isHr)
                        ? "btn-primary"
                        : "btn-outline",
                    )}
                  >
                    <Eye className="size-3.5" />
                    {actionLabel}
                  </button>
                  {isHr && row.status !== "ENROLLED" && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(row)}
                      title="Delete full onboarding record"
                      aria-label={`Delete ${row.displayName}`}
                      className="grid size-9 cursor-pointer place-items-center rounded-lg border border-rose-200 text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              </div>

              <OnboardingTimeline row={row} />
            </motion.div>
          );
        })}
      </div>

      <Dialog open={Boolean(selectedId)} onOpenChange={(open) => !open && closeCandidate()}>
        <DialogContent
          className="max-h-[90vh] overflow-y-auto sm:max-w-3xl"
          onCloseAutoFocus={() => router.replace("/recruitment")}
        >
          <DialogHeader>
            <DialogTitle>{selected?.displayName ?? "Candidate"}</DialogTitle>
            <DialogDescription>
              Joining date {selected?.joiningDate ?? "—"} · Track sequential HR, IT, and Admin readiness before joining day enrollment.
            </DialogDescription>
          </DialogHeader>

          {detailQuery.isLoading && <div className="h-40 animate-pulse rounded-xl bg-muted" />}
          {selected && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium",
                      STATUS_CLASS[selected.status],
                    )}
                  >
                    {ONBOARDING_STATUS_LABELS[selected.status]}
                  </span>
                  {selected.fullName && (
                    <span className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 dark:border-border dark:text-slate-300">
                      {selected.fullName}
                    </span>
                  )}
                  {selected.scotEmail && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 font-mono text-xs font-medium text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
                      <Mail className="size-3.5" />
                      {selected.scotEmail}
                    </span>
                  )}
                </div>

                {isHr &&
                  selected.status !== "ENROLLED" &&
                  selected.status !== "CANCELLED" && (
                    <div className="flex items-center gap-1.5">
                      {editingJoiningDate ? (
                        <>
                          <Input
                            type="date"
                            value={nextJoiningDate}
                            onChange={(e) => setNextJoiningDate(e.target.value)}
                            className="h-8 w-36 text-xs"
                          />
                          <WriteButton
                            type="button"
                            pending={updateJoiningDate.isPending}
                            disabled={!nextJoiningDate}
                            onClick={() => {
                              if (!actorUserId || !nextJoiningDate) return;
                              void actionGuard.run(async () => {
                                try {
                                  await updateJoiningDate.mutateAsync({
                                    id: selected.id,
                                    joiningDate: nextJoiningDate,
                                    actorRole: "HR",
                                    actorUserId,
                                  });
                                  setEditingJoiningDate(false);
                                } catch {
                                  // toast handled
                                }
                              });
                            }}
                            className="btn-primary inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs"
                          >
                            <Check className="size-3.5" />
                            Save
                          </WriteButton>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingJoiningDate(false);
                              setNextJoiningDate(selected.joiningDate);
                            }}
                            className="btn-outline h-8 cursor-pointer rounded-lg px-2 text-xs"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setNextJoiningDate(selected.joiningDate);
                            setEditingJoiningDate(true);
                          }}
                          className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs"
                        >
                          <CalendarDays className="size-3.5" />
                          Change joining date
                        </button>
                      )}
                    </div>
                  )}
              </div>

              {/* Progress Timeline */}
              <OnboardingTimeline row={selected} />

              {isHr && selected.token && selected.status === "INVITED" && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    readOnly
                    value={onboardingLink(selected.token)}
                    onFocus={(event) => event.currentTarget.select()}
                    aria-label="Onboarding link"
                    className="h-9 flex-1 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void copyLink(selected.token)}
                    className="btn-outline inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-sm"
                  >
                    <Copy className="size-3.5" />
                    Copy onboarding link
                  </button>
                </div>
              )}

              {/* STAGE 3: IT Preparation (DI — it@scot.lk) */}
              {selected.status !== "INVITED" && selected.status !== "CANCELLED" && (
                <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 dark:border-border dark:bg-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Laptop className="size-4 text-steel dark:text-primary" />
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Step 1 · IT Assets &amp; Official SCOT Email
                      </h3>
                    </div>
                    {selected.itReadyAt ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="size-3.5" />
                        IT Ready
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        {selected.status === "CONFIRMED"
                          ? "Pending Digital Infrastructure"
                          : "Waiting for HR confirmation"}
                      </span>
                    )}
                  </div>

                  {selected.itReadyAt ? (
                    <PreparedStageSummary
                      email={selected.scotEmail}
                      readyBy={
                        selected.itReadyBy
                          ? formatStaffCardName(selected.itReadyBy)
                          : "Digital Infrastructure"
                      }
                      readyAt={selected.itReadyAt}
                      items={selected.itPreparationItems ?? []}
                    />
                  ) : isDi && selected.status === "CONFIRMED" ? (
                    <div className="space-y-4">
                      <div>
                        <Label htmlFor="scotEmailInput">
                          Official SCOT Email (@scot.lk) *
                        </Label>
                        <Input
                          id="scotEmailInput"
                          type="email"
                          value={scotEmail}
                          onChange={(e) => setScotEmail(e.target.value)}
                          placeholder="firstname.lastname@scot.lk"
                          className="mt-1.5 font-mono text-sm"
                        />
                        <p className="mt-1 text-[11px] text-slate-500">
                          The new employee will sign in to SCOT Campus UMS using this @scot.lk email.
                        </p>
                      </div>

                      <AssetRowsBuilder
                        label="IT Assets (add row by row)"
                        rows={itRows}
                        setRows={setItRows}
                        catalogAssets={itAssetsQuery.data ?? []}
                        namePlaceholder="e.g. Dell Latitude Laptop, Monitor, Mouse"
                      />

                      <div className="flex justify-end">
                        <WriteButton
                          type="button"
                          pending={markItReady.isPending}
                          onClick={handleSubmitItReady}
                          className="btn-primary inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold"
                        >
                          <CheckCircle2 className="size-4" />
                          Mark IT Ready
                        </WriteButton>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {selected.status === "SUBMITTED"
                        ? "HR needs to confirm the candidate's submission before IT preparation starts."
                        : "Digital Infrastructure (it@scot.lk) will assign the official @scot.lk email and IT assets here."}
                    </p>
                  )}
                </div>
              )}

              {/* STAGE 4: Admin Assets Preparation (Admin & Logistics — unlocks after IT Ready) */}
              {selected.status !== "INVITED" && selected.status !== "CANCELLED" && (
                <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 dark:border-border dark:bg-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Package className="size-4 text-steel dark:text-primary" />
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Step 2 · Admin &amp; Logistics Assets
                      </h3>
                    </div>
                    {selected.adminReadyAt ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="size-3.5" />
                        Admin Ready
                      </span>
                    ) : !selected.itReadyAt ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <Lock className="size-3" />
                        Unlocks after IT Ready
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Pending Admin &amp; Logistics
                      </span>
                    )}
                  </div>

                  {selected.adminReadyAt ? (
                    <PreparedStageSummary
                      readyBy={
                        selected.adminReadyBy
                          ? formatStaffCardName(selected.adminReadyBy)
                          : "Admin & Logistics"
                      }
                      readyAt={selected.adminReadyAt}
                      items={selected.adminPreparationItems ?? []}
                    />
                  ) : isAdmin && selected.status === "CONFIRMED" && selected.itReadyAt ? (
                    <div className="space-y-4">
                      <AssetRowsBuilder
                        label="Admin Assets (add row by row)"
                        rows={adminRows}
                        setRows={setAdminRows}
                        catalogAssets={nonItAssetsQuery.data ?? []}
                        namePlaceholder="e.g. Office Desk, Chair, Locker Key, Staff Access Card"
                      />

                      <div className="flex justify-end">
                        <WriteButton
                          type="button"
                          pending={markAdminReady.isPending}
                          onClick={handleSubmitAdminReady}
                          className="btn-primary inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold"
                        >
                          <CheckCircle2 className="size-4" />
                          Mark Admin Ready
                        </WriteButton>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {!selected.itReadyAt
                        ? "Waiting for Digital Infrastructure (it@scot.lk) to mark IT assets & SCOT email ready first."
                        : "Admin & Logistics will add prepared Non-IT assets and mark Admin Ready."}
                    </p>
                  )}
                </div>
              )}

              {/* Candidate Profile Details */}
              {(selected.fullName ||
                selected.dateOfBirth ||
                Object.values(selectedProfile).some(Boolean)) && (
                <div className="space-y-3 rounded-xl border border-slate-200/80 bg-muted/30 p-4 dark:border-border">
                  <div className="flex items-center gap-2">
                    <UserRound className="size-4 text-steel dark:text-primary" />
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Submitted Profile Details
                    </p>
                  </div>
                  <div className="grid gap-2.5 text-xs sm:grid-cols-2">
                    <DetailField
                      label="Title & Legal Name"
                      value={[
                        selectedProfile.title ? TITLE_LABELS[selectedProfile.title] : null,
                        selected.fullName,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    />
                    <DetailField label="Date of birth" value={selected.dateOfBirth} />
                    <DetailField
                      label="Gender"
                      value={selectedProfile.gender ? GENDER_LABELS[selectedProfile.gender] : null}
                    />
                    <DetailField
                      label="Marital status"
                      value={
                        selectedProfile.maritalStatus
                          ? MARITAL_LABELS[selectedProfile.maritalStatus]
                          : null
                      }
                    />
                    <DetailField label="NIC" value={selectedProfile.nic} />
                    <DetailField label="Passport" value={selectedProfile.passportNumber} />
                    <DetailField label="Mobile phone" value={selectedProfile.phone} />
                    <DetailField
                      label="Personal email"
                      value={selectedProfile.personalEmail ?? selected.expectedEmail}
                    />
                    <DetailField label="Secondary mobile" value={selectedProfile.personalMobile2} />
                    <DetailField label="Landline" value={selectedProfile.landline} />
                    <DetailField label="Residential address" value={selectedProfile.address} wide />
                    <DetailField
                      label="Permanent address"
                      value={
                        selectedProfile.permanentAddress &&
                        selectedProfile.permanentAddress !== selectedProfile.address
                          ? selectedProfile.permanentAddress
                          : null
                      }
                      wide
                    />
                    <DetailField
                      label="Temporary address"
                      value={selectedProfile.temporaryAddress}
                      wide
                    />
                  </div>

                  {(selectedProfile.emergencyContactName ||
                    selectedProfile.emergencyContactPhone) && (
                    <div className="border-t border-slate-200/70 pt-3 dark:border-border">
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <HeartHandshake className="size-3.5 text-steel dark:text-primary" />
                        Emergency Contact
                      </div>
                      <div className="grid gap-2.5 text-xs sm:grid-cols-2">
                        <DetailField label="Name" value={selectedProfile.emergencyContactName} />
                        <DetailField
                          label="Relationship"
                          value={selectedProfile.emergencyContactRelationship}
                        />
                        <DetailField label="Phone" value={selectedProfile.emergencyContactPhone} />
                        <DetailField
                          label="Address"
                          value={selectedProfile.emergencyContactAddress}
                        />
                      </div>
                    </div>
                  )}

                  {(selectedProfile.bankName ||
                    selectedProfile.bankAccountNumber ||
                    selectedProfile.medicalConditions ||
                    selectedProfile.allergies ||
                    selectedProfile.doctorName) && (
                    <div className="border-t border-slate-200/70 pt-3 dark:border-border">
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <Landmark className="size-3.5 text-steel dark:text-primary" />
                        Bank &amp; Medical Details
                      </div>
                      <div className="grid gap-2.5 text-xs sm:grid-cols-2">
                        <DetailField label="Bank" value={selectedProfile.bankName} />
                        <DetailField label="Branch" value={selectedProfile.bankBranch} />
                        <DetailField
                          label="Account number"
                          value={selectedProfile.bankAccountNumber}
                        />
                        <DetailField
                          label="Medical conditions"
                          value={selectedProfile.medicalConditions}
                        />
                        <DetailField label="Allergies" value={selectedProfile.allergies} />
                        <DetailField
                          label="Doctor"
                          value={[selectedProfile.doctorName, selectedProfile.doctorPhone]
                            .filter(Boolean)
                            .join(" · ")}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Documents (visible to HR & DI) */}
              {(isHr || isDi) && (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Documents ({selected.documents.length})
                  </p>
                  {selected.documents.length === 0 ? (
                    <p className="text-sm text-slate-500">No documents uploaded yet.</p>
                  ) : (
                    <ul className="space-y-2">
                      {selected.documents.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 dark:border-border"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {DOCUMENT_KIND_LABELS[doc.kind]}
                            </p>
                            <p className="truncate text-xs text-slate-500">{doc.fileName}</p>
                          </div>
                          {doc.fileUrl && (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openFileInNewTab(doc.fileUrl!, doc.fileName)}
                                className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs"
                              >
                                <Eye className="size-3.5" />
                                View
                              </button>
                              <button
                                type="button"
                                onClick={() => downloadFromUrl(doc.fileUrl!, doc.fileName)}
                                className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs"
                              >
                                <Download className="size-3.5" />
                                Download
                              </button>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Active Held Catalog Assets */}
              {selected.assetHolds.filter((hold) => !hold.releasedAt).length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Reserved Inventory Assets
                  </p>
                  <ul className="space-y-2">
                    {selected.assetHolds
                      .filter((hold) => !hold.releasedAt)
                      .map((hold) => (
                        <li
                          key={hold.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 dark:border-border"
                        >
                          <div>
                            <p className="text-sm font-medium">
                              {hold.asset.assetCode} · {hold.asset.name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {hold.asset.category === "IT" ? "IT" : "Admin"} · Held by{" "}
                              {formatStaffCardName(hold.assignedBy)}
                            </p>
                          </div>
                          {!hold.convertedAt && (isDi || isHr) && selected.status !== "ENROLLED" && (
                            <WriteButton
                              type="button"
                              pending={releaseAsset.isPending}
                              onClick={() => {
                                if (!actorUserId) return;
                                void actionGuard.run(async () => {
                                  try {
                                    await releaseAsset.mutateAsync({
                                      id: selected.id,
                                      holdId: hold.id,
                                      actorRole: view,
                                      actorUserId,
                                    });
                                  } catch {
                                    // toast handled
                                  }
                                });
                              }}
                              className="btn-outline h-8 rounded-lg px-2 text-xs"
                            >
                              Release
                            </WriteButton>
                          )}
                        </li>
                      ))}
                  </ul>
                </div>
              )}

              {/* HR Enrollment Readiness Banner */}
              {isHr && selected.status === "CONFIRMED" && !canEnrollNow && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/35 dark:text-amber-200">
                  <Lock className="size-4 shrink-0" />
                  <span>
                    {!selected.itReadyAt
                      ? "Waiting for Digital Infrastructure (it@scot.lk) to assign the @scot.lk email and mark IT assets ready."
                      : !selected.adminReadyAt
                        ? "IT is ready. Waiting for Admin & Logistics to mark Admin assets ready."
                        : joiningDatePassed
                          ? `All assets are ready, but joining date (${selected.joiningDate}) has passed. Update the joining date to today (${todayColombo}) to enroll, or delete this record.`
                          : `IT & Admin assets are ready! Enrollment unlocks on the joining date (${selected.joiningDate}).`}
                  </span>
                </div>
              )}
            </div>
          )}

          {isHr && selected && selected.status !== "ENROLLED" && (
            <DialogFooter className="gap-2 sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(selected)}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 px-3.5 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-900/70 dark:text-rose-300 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="size-4" />
                  Delete record
                </button>
                {selected.status !== "CANCELLED" && (
                  <button
                    type="button"
                    onClick={() => setCancelOpen(true)}
                    className="btn-outline h-10 cursor-pointer rounded-lg px-3.5 text-sm text-slate-600 dark:text-slate-300"
                  >
                    Cancel invite
                  </button>
                )}
              </div>

              {selected.status !== "CANCELLED" && (
                <div className="flex flex-col gap-2 sm:flex-row">
                  {selected.status === "SUBMITTED" && (
                    <WriteButton
                      type="button"
                      pending={confirm.isPending}
                      onClick={() => {
                        if (!actorUserId) return;
                        void actionGuard.run(async () => {
                          try {
                            await confirm.mutateAsync({
                              id: selected.id,
                              actorRole: "HR",
                              actorUserId,
                            });
                          } catch {
                            // toast handled
                          }
                        });
                      }}
                      className="btn-primary h-10 rounded-lg px-4 text-sm"
                    >
                      Confirm submission
                    </WriteButton>
                  )}
                  {selected.status === "CONFIRMED" && (
                    <button
                      type="button"
                      disabled={!canEnrollNow}
                      title={
                        canEnrollNow
                          ? "Enroll employee into SCOT Campus UMS"
                          : !selected.itReadyAt
                            ? "Waiting for IT preparation"
                            : !selected.adminReadyAt
                              ? "Waiting for Admin preparation"
                              : `Available only on joining date (${selected.joiningDate})`
                      }
                      onClick={() => setEnrollOpen(true)}
                      className="btn-primary inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {canEnrollNow ? (
                        <Link2 className="size-4" />
                      ) : (
                        <Lock className="size-4" />
                      )}
                      Enroll
                    </button>
                  )}
                </div>
              )}
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New onboarding link</DialogTitle>
            <DialogDescription>
              Create a private form link. Send it to the upcoming employee outside this system.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="expectedName">Expected name</Label>
              <Input
                id="expectedName"
                value={expectedName}
                onChange={(e) => setExpectedName(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="expectedEmail">Personal email</Label>
              <Input
                id="expectedEmail"
                type="email"
                value={expectedEmail}
                onChange={(e) => setExpectedEmail(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="joiningDate">Joining date *</Label>
              <Input
                id="joiningDate"
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="notes">Note</Label>
              <Input
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1.5"
              />
            </div>
          </div>
          <DialogFooter>
            <WriteButton
              type="button"
              pending={inviteGuard.pending}
              onClick={() => {
                if (!actorUserId) return;
                if (!joiningDate) {
                  toast.error("Joining date is required");
                  return;
                }
                void inviteGuard.run(async () => {
                  try {
                    const created = await createInvite.mutateAsync({
                      expectedName: expectedName.trim() || undefined,
                      expectedEmail: expectedEmail.trim() || undefined,
                      joiningDate,
                      notes: notes.trim() || undefined,
                      actorRole: "HR",
                      actorUserId,
                    });
                    setInviteOpen(false);
                    setExpectedName("");
                    setExpectedEmail("");
                    setJoiningDate("");
                    setNotes("");
                    openCandidate(created);
                    if (created.token) await copyLink(created.token);
                  } catch {
                    // toast handled
                  }
                });
              }}
              className="btn-primary h-10 w-full rounded-lg px-4 text-sm sm:w-auto"
            >
              Create and copy link
            </WriteButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {selected && (
        <StaffFormDialog
          open={enrollOpen}
          onOpenChange={setEnrollOpen}
          actorView="HR"
          saving={enroll.isPending}
          createTitle="Enroll employee"
          createDescription="Official SCOT email, personal details, contact info, emergency contact, bank details, and joining documents are prefilled automatically."
          submitLabel="Enroll"
          prefill={{
            email: selected.scotEmail ?? "",
            title: selectedProfile.title,
            firstName: selected.firstName ?? "",
            lastName: selected.lastName ?? "",
            fullName: selected.fullName ?? selected.displayName,
            dateOfBirth: selected.dateOfBirth ?? "",
            joinedAt: selected.joiningDate,
            gender: selectedProfile.gender,
            maritalStatus: selectedProfile.maritalStatus,
            nic: selectedProfile.nic ?? "",
            phone: selectedProfile.phone ?? "",
            personalEmail:
              selectedProfile.personalEmail ?? selected.expectedEmail ?? "",
            address: selectedProfile.address ?? "",
            emergencyContactName: selectedProfile.emergencyContactName ?? "",
            emergencyContactRelationship:
              selectedProfile.emergencyContactRelationship ?? "",
            emergencyContactPhone: selectedProfile.emergencyContactPhone ?? "",
            emergencyContactAddress:
              selectedProfile.emergencyContactAddress ?? "",
            passportNumber: selectedProfile.passportNumber ?? "",
            permanentAddress:
              selectedProfile.permanentAddress ?? selectedProfile.address ?? "",
            temporaryAddress: selectedProfile.temporaryAddress ?? "",
            landline: selectedProfile.landline ?? "",
            personalMobile2: selectedProfile.personalMobile2 ?? "",
            bankName: selectedProfile.bankName ?? "",
            bankAccountNumber: selectedProfile.bankAccountNumber ?? "",
            bankBranch: selectedProfile.bankBranch ?? "",
            medicalConditions: selectedProfile.medicalConditions ?? "",
            allergies: selectedProfile.allergies ?? "",
            doctorName: selectedProfile.doctorName ?? "",
            doctorPhone: selectedProfile.doctorPhone ?? "",
          }}
          onCreate={async (payload) => {
            if (!actorUserId) throw new Error("HR account is not ready");
            try {
              await enroll.mutateAsync({
                id: selected.id,
                payload: { ...payload, actorUserId, actorRole: "HR" },
              });
              setEnrollOpen(false);
            } catch (error) {
              throw error;
            }
          }}
          onUpdate={async () => undefined}
        />
      )}

      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this invitation?</AlertDialogTitle>
            <AlertDialogDescription>
              The public form will close and any held IT or Admin assets will return to stock.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep invitation</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!selected || !actorUserId) return;
                void actionGuard.run(async () => {
                  try {
                    await cancel.mutateAsync({
                      id: selected.id,
                      actorRole: "HR",
                      actorUserId,
                    });
                    setCancelOpen(false);
                    closeCandidate();
                  } catch {
                    // toast handled
                  }
                });
              }}
            >
              Cancel invitation
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Permanently delete onboarding record?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove{" "}
              <span className="font-semibold text-foreground">
                {deleteTarget?.displayName}
              </span>
              , all uploaded documents, and any related onboarding alerts. Any held IT or Admin
              assets will be automatically released back to available stock.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep record</AlertDialogCancel>
            <AlertDialogAction
              className="bg-rose-600 text-white hover:bg-rose-700"
              onClick={() => {
                if (!deleteTarget || !actorUserId) return;
                const targetId = deleteTarget.id;
                void actionGuard.run(async () => {
                  try {
                    await deleteRecord.mutateAsync({
                      id: targetId,
                      actorRole: "HR",
                      actorUserId,
                    });
                    setDeleteTarget(null);
                    if (selectedId === targetId) closeCandidate();
                  } catch {
                    // toast handled
                  }
                });
              }}
            >
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <OffboardingPanel />
    </div>
  );
}

function AssetRowsBuilder({
  label,
  rows,
  setRows,
  catalogAssets,
  namePlaceholder,
}: {
  label: string;
  rows: PrepRow[];
  setRows: React.Dispatch<React.SetStateAction<PrepRow[]>>;
  catalogAssets: Asset[];
  namePlaceholder: string;
}) {
  const updateRow = (key: string, patch: Partial<PrepRow>) => {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  };

  const removeRow = (key: string) => {
    setRows((current) =>
      current.length <= 1 ? [makePrepRow()] : current.filter((row) => row.key !== key),
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          {label} *
        </Label>
        <button
          type="button"
          onClick={() => setRows((current) => [...current, makePrepRow()])}
          className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium"
        >
          <Plus className="size-3.5" />
          Add row
        </button>
      </div>

      <div className="space-y-2">
        {rows.map((row, idx) => {
          const pickedByOtherRows = new Set(
            rows
              .filter((other) => other.key !== row.key && other.assetId)
              .map((other) => other.assetId),
          );
          return (
          <div
            key={row.key}
            className="grid gap-2 rounded-xl border border-slate-200/80 bg-muted/25 p-3 dark:border-border sm:grid-cols-12"
          >
            {catalogAssets.length > 0 && (
              <div className="sm:col-span-12">
                <Select
                  value={row.assetId || "__custom__"}
                  onValueChange={(value) => {
                    if (value === "__custom__") {
                      updateRow(row.key, { assetId: "" });
                      return;
                    }
                    const found = catalogAssets.find((item) => item.id === value);
                    if (found) {
                      updateRow(row.key, {
                        assetId: found.id,
                        name: `${found.assetCode} · ${found.name}`,
                        serialNumber: found.serialNumber || "",
                        quantity: "1",
                      });
                    }
                  }}
                >
                  <SelectTrigger className="h-8 bg-white text-xs dark:bg-card">
                    <SelectValue placeholder="Pick from available inventory (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__custom__">
                      Custom / manual entry (type below)
                    </SelectItem>
                    {catalogAssets.map((asset) => (
                      <SelectItem
                        key={asset.id}
                        value={asset.id}
                        disabled={pickedByOtherRows.has(asset.id)}
                      >
                        {asset.assetCode} · {asset.name}
                        {asset.serialNumber ? ` (SN: ${asset.serialNumber})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="sm:col-span-6">
              <Input
                value={row.name}
                onChange={(e) => updateRow(row.key, { name: e.target.value })}
                placeholder={`Item #${idx + 1} (${namePlaceholder})`}
                className="h-9 bg-white text-xs dark:bg-card"
              />
            </div>
            <div className="sm:col-span-3">
              <Input
                value={row.serialNumber}
                onChange={(e) => updateRow(row.key, { serialNumber: e.target.value })}
                placeholder="Serial / Tag No."
                className="h-9 bg-white font-mono text-xs dark:bg-card"
              />
            </div>
            <div className="flex items-center gap-1.5 sm:col-span-3">
              <Input
                type="number"
                min={1}
                max={100}
                value={row.quantity}
                onChange={(e) => updateRow(row.key, { quantity: e.target.value })}
                aria-label="Quantity"
                placeholder="Qty"
                className="h-9 bg-white text-xs dark:bg-card"
              />
              <button
                type="button"
                onClick={() => removeRow(row.key)}
                aria-label="Remove row"
                className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
}

function PreparedStageSummary({
  email,
  readyBy,
  readyAt,
  items,
}: {
  email?: string | null;
  readyBy: string;
  readyAt: string;
  items: OnboardingPreparationItem[];
}) {
  return (
    <div className="space-y-2.5 text-xs">
      <p className="text-slate-500 dark:text-slate-400">
        Marked ready by <span className="font-medium text-slate-700 dark:text-slate-200">{readyBy}</span> on{" "}
        {new Date(readyAt).toLocaleString()}
      </p>
      {email && (
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 font-mono text-xs font-semibold text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
          <Mail className="size-3.5" />
          {email}
        </div>
      )}
      {items.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200/80 dark:border-border">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3 py-2">Asset</th>
                <th className="px-3 py-2">Serial / Tag No.</th>
                <th className="px-3 py-2 text-right">Qty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-border">
              {items.map((item, idx) => (
                <tr key={idx}>
                  <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-100">
                    {item.name}
                  </td>
                  <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-300">
                    {item.serialNumber || "—"}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                    {item.quantity}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function DetailField({
  label,
  value,
  wide,
}: {
  label: string;
  value?: string | null;
  wide?: boolean;
}) {
  if (!value?.trim()) return null;
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-0.5 text-xs font-medium text-slate-900 dark:text-slate-100">
        {value}
      </p>
    </div>
  );
}
