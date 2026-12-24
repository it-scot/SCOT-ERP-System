"use client";

import { motion } from "framer-motion";
import { copyTextToClipboard } from "@/lib/clipboard";
import {
  CalendarDays,
  Check,
  Copy,
  Download,
  Eye,
  HeartHandshake,
  Landmark,
  Link2,
  Lock,
  Plus,
  Search,
  Trash2,
  UserPlus,
  UserRound,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { WriteButton, useSubmitGuard } from "@/components/erp/WriteButton";
import { OffboardingPanel } from "@/components/erp/onboarding/OffboardingPanel";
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
  useAssignOnboardingAsset,
  useCancelOnboarding,
  useConfirmOnboarding,
  useCreateOnboardingInvite,
  useDeleteOnboarding,
  useEnrollOnboarding,
  useOnboardingDetail,
  useOnboardingList,
  useReleaseOnboardingAsset,
  useUpdateOnboardingJoiningDate,
} from "@/hooks/use-onboarding";
import { colomboDateKey } from "@/lib/bookings";
import { downloadFromUrl, openFileInNewTab } from "@/lib/profile";
import {
  DOCUMENT_KIND_LABELS,
  ONBOARDING_STATUS_LABELS,
  onboardingLink,
  type OnboardingCandidate,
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

export function RecruitmentWorkspace() {
  const { view } = useDashboardView();
  const actor = useDashboardActor();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isHr = view === "HR";
  const isDi = view === "DI";
  const actorUserId = actor.user?.id ?? null;

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [status, setStatus] = useState("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get("id"));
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
  const [assetId, setAssetId] = useState("");

  const listQuery = useOnboardingList(actorUserId, isHr || isDi ? view : null, {
    search: debouncedSearch || undefined,
    status: isHr ? status : undefined,
  });
  const detailQuery = useOnboardingDetail(selectedId, actorUserId, isHr || isDi ? view : null);
  const createInvite = useCreateOnboardingInvite();
  const confirm = useConfirmOnboarding();
  const cancel = useCancelOnboarding();
  const deleteRecord = useDeleteOnboarding();
  const updateJoiningDate = useUpdateOnboardingJoiningDate();
  const enroll = useEnrollOnboarding();
  const assignAsset = useAssignOnboardingAsset();
  const releaseAsset = useReleaseOnboardingAsset();
  const assetsQuery = useAssets(
    { category: "IT", status: "AVAILABLE" },
    { enabled: isDi },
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
      assignAsset.isPending ||
      releaseAsset.isPending,
  );

  useEffect(() => {
    const id = searchParams.get("id");
    if (id) setSelectedId(id);
  }, [searchParams]);

  const rows = listQuery.data ?? [];
  const selected = detailQuery.data ?? rows.find((row) => row.id === selectedId) ?? null;

  useEffect(() => {
    setEditingJoiningDate(false);
    setNextJoiningDate(selected?.joiningDate ?? "");
  }, [selected?.id, selected?.joiningDate]);

  const filtered = useMemo(() => rows, [rows]);
  const todayColombo = colomboDateKey();
  const isJoiningDateToday = Boolean(
    selected && selected.joiningDate === todayColombo,
  );
  const joiningDatePassed = Boolean(
    selected && selected.joiningDate < todayColombo,
  );

  if (!isHr && !isDi) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-8 text-sm text-slate-600 dark:border-border dark:bg-card/90 dark:text-slate-300">
        Onboarding/Offboarding is available to HR and Digital Infrastructure.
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
            placeholder="Search name or email"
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
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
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
            {isHr ? "No onboarding records yet" : "No upcoming employees waiting for IT assets"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {isHr
              ? "Create an onboarding link and send it to the new joiner."
              : "Submitted and confirmed candidates will appear here."}
          </p>
        </div>
      )}

      <div className="grid gap-3">
        {filtered.map((row) => {
          const canEnrollToday = row.joiningDate === todayColombo;
          return (
            <motion.div
              key={row.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm transition-all hover:shadow-md dark:border-border dark:bg-card/90"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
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
                    {isHr && row.status === "CONFIRMED" && canEnrollToday && (
                      <span className="rounded-full bg-gold/25 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-gold">
                        Joining today — ready to enroll
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Joining {row.joiningDate}
                    {row.profileData?.personalEmail || row.expectedEmail
                      ? ` · ${row.profileData?.personalEmail ?? row.expectedEmail}`
                      : ""}
                    {row.profileData?.phone ? ` · ${row.profileData.phone}` : ""}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    {row.documentCount} document{row.documentCount === 1 ? "" : "s"} ·{" "}
                    {row.assetHolds.length} IT hold
                    {row.assetHolds.length === 1 ? "" : "s"}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedId(row.id)}
                    className={cn(
                      "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-all hover:scale-[1.02] active:scale-[0.98]",
                      row.status === "SUBMITTED"
                        ? "btn-primary"
                        : "btn-outline",
                    )}
                  >
                    <Eye className="size-3.5" />
                    {row.status === "SUBMITTED" ? "Review submission" : "Review"}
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
            </motion.div>
          );
        })}
      </div>

      <Dialog open={Boolean(selectedId)} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent
          className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
          onCloseAutoFocus={() => router.replace("/recruitment")}
        >
          <DialogHeader>
            <DialogTitle>{selected?.displayName ?? "Candidate"}</DialogTitle>
            <DialogDescription>
              Joining date {selected?.joiningDate ?? "—"}. Review submitted details, documents, and IT preparation.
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
                          onClick={() => setEditingJoiningDate(true)}
                          className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs"
                        >
                          <CalendarDays className="size-3.5" />
                          Change joining date
                        </button>
                      )}
                    </div>
                  )}
              </div>

              {isHr &&
                selected.token &&
                selected.status === "INVITED" && (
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

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  IT assets
                </p>
                {selected.assetHolds.filter((hold) => !hold.releasedAt).length === 0 ? (
                  <p className="text-sm text-slate-500">No IT assets held yet.</p>
                ) : (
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
                              Held by {formatStaffCardName(hold.assignedBy)}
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
                                    // toast handled by mutation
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
                )}

                {isDi && (selected.status === "SUBMITTED" || selected.status === "CONFIRMED") && (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <Select value={assetId} onValueChange={setAssetId}>
                      <SelectTrigger className="flex-1">
                        <SelectValue placeholder="Select available IT asset" />
                      </SelectTrigger>
                      <SelectContent>
                        {(assetsQuery.data ?? []).map((asset) => (
                          <SelectItem key={asset.id} value={asset.id}>
                            {asset.assetCode} · {asset.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <WriteButton
                      type="button"
                      pending={assignAsset.isPending}
                      disabled={!assetId}
                      onClick={() => {
                        if (!actorUserId || !assetId) return;
                        void actionGuard.run(async () => {
                          try {
                            await assignAsset.mutateAsync({
                              id: selected.id,
                              assetId,
                              actorRole: "DI",
                              actorUserId,
                            });
                            setAssetId("");
                          } catch {
                            // toast handled
                          }
                        });
                      }}
                      className="btn-primary h-10 rounded-lg px-4 text-sm"
                    >
                      Hold asset
                    </WriteButton>
                  </div>
                )}
              </div>

              {isHr && selected.status === "CONFIRMED" && !isJoiningDateToday && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/35 dark:text-amber-200">
                  <Lock className="size-4 shrink-0" />
                  <span>
                    {joiningDatePassed
                      ? `Joining date (${selected.joiningDate}) has passed. Update the joining date to today (${todayColombo}) to enable enrollment, or delete this record if the candidate is not joining.`
                      : `Enrollment is locked until the candidate's joining date (${selected.joiningDate}).`}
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
                      disabled={!isJoiningDateToday}
                      title={
                        isJoiningDateToday
                          ? "Enroll employee into UMS"
                          : `Available only on joining date (${selected.joiningDate})`
                      }
                      onClick={() => setEnrollOpen(true)}
                      className="btn-primary inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isJoiningDateToday ? (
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
                    setSelectedId(created.id);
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
          createDescription="Enter the SCOT email, department, designation, and shift. Personal, contact, emergency, bank, and document details are prefilled from the onboarding submission."
          submitLabel="Enroll"
          prefill={{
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
              The public form will close and any held IT assets will return to stock.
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
                    setSelectedId(null);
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
              , all uploaded documents, and any related onboarding alerts. Any held IT assets will be
              automatically released back to available stock.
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
                    if (selectedId === targetId) setSelectedId(null);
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
