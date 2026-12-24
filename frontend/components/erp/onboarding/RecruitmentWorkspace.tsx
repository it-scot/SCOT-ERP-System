"use client";

import { motion } from "framer-motion";
import { copyTextToClipboard } from "@/lib/clipboard";
import {
  Copy,
  FileText,
  Link2,
  Plus,
  Search,
  UserPlus,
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
  useEnrollOnboarding,
  useOnboardingDetail,
  useOnboardingList,
  useReleaseOnboardingAsset,
} from "@/hooks/use-onboarding";
import { downloadFromUrl } from "@/lib/profile";
import {
  DOCUMENT_KIND_LABELS,
  ONBOARDING_STATUS_LABELS,
  onboardingLink,
  type OnboardingStatus,
} from "@/lib/onboarding";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

const STATUS_CLASS: Record<OnboardingStatus, string> = {
  INVITED: "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900",
  SUBMITTED: "bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-900",
  CONFIRMED: "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900",
  ENROLLED: "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900",
  CANCELLED: "bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-900",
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
  const [assetId, setAssetId] = useState("");

  const listQuery = useOnboardingList(actorUserId, isHr || isDi ? view : null, {
    search: debouncedSearch || undefined,
    status: isHr ? status : undefined,
  });
  const detailQuery = useOnboardingDetail(selectedId, actorUserId, isHr || isDi ? view : null);
  const createInvite = useCreateOnboardingInvite();
  const confirm = useConfirmOnboarding();
  const cancel = useCancelOnboarding();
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
    confirm.isPending || cancel.isPending || assignAsset.isPending || releaseAsset.isPending,
  );

  useEffect(() => {
    const id = searchParams.get("id");
    if (id) setSelectedId(id);
  }, [searchParams]);

  const rows = listQuery.data ?? [];
  const selected = detailQuery.data ?? rows.find((row) => row.id === selectedId) ?? null;

  const filtered = useMemo(() => rows, [rows]);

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

  return (
    <div>
      <PageHeader eyebrow="People" title="Onboarding/Offboarding">
        {isHr && (
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="btn-primary inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98]"
          >
            <Plus className="size-4" />
            New onboarding link
          </button>
        )}
      </PageHeader>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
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
        {filtered.map((row) => (
          <motion.button
            key={row.id}
            type="button"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={() => setSelectedId(row.id)}
            className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm transition-all hover:shadow-md dark:border-border dark:bg-card/90"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {row.displayName}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Joining {row.joiningDate}
                  {row.expectedEmail ? ` · ${row.expectedEmail}` : ""}
                </p>
              </div>
              <span className={cn("rounded-full px-3 py-1 text-xs font-medium", STATUS_CLASS[row.status])}>
                {ONBOARDING_STATUS_LABELS[row.status]}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {row.documentCount} document{row.documentCount === 1 ? "" : "s"} · {row.assetHolds.length} IT hold
              {row.assetHolds.length === 1 ? "" : "s"}
            </p>
          </motion.button>
        ))}
      </div>

      <Dialog open={Boolean(selectedId)} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" onCloseAutoFocus={() => router.replace("/recruitment")}>
          <DialogHeader>
            <DialogTitle>{selected?.displayName ?? "Candidate"}</DialogTitle>
            <DialogDescription>
              Joining date {selected?.joiningDate ?? "—"}. Review documents and continue enrollment.
            </DialogDescription>
          </DialogHeader>

          {detailQuery.isLoading && <div className="h-40 animate-pulse rounded-xl bg-muted" />}
          {selected && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <span className={cn("rounded-full px-3 py-1 text-xs font-medium", STATUS_CLASS[selected.status])}>
                  {ONBOARDING_STATUS_LABELS[selected.status]}
                </span>
                {selected.fullName && (
                  <span className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 dark:border-border dark:text-slate-300">
                    {selected.fullName}
                  </span>
                )}
              </div>

              {isHr && selected.token && selected.status !== "CANCELLED" && selected.status !== "ENROLLED" && (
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

              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-500">Documents</p>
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
                          <p className="truncate text-sm font-medium">{doc.fileName}</p>
                          <p className="text-xs text-slate-500">{DOCUMENT_KIND_LABELS[doc.kind]}</p>
                        </div>
                        {doc.fileUrl && (
                          <button
                            type="button"
                            onClick={() => downloadFromUrl(doc.fileUrl!, doc.fileName)}
                            className="btn-outline inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs"
                          >
                            <FileText className="size-3.5" />
                            Open
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-500">IT assets</p>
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
            </div>
          )}

          {isHr && selected && selected.status !== "ENROLLED" && selected.status !== "CANCELLED" && (
            <DialogFooter className="gap-2 sm:justify-between">
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="btn-outline h-10 rounded-lg px-4 text-sm text-rose-700"
              >
                Cancel invite
              </button>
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
                    className="btn-outline h-10 rounded-lg px-4 text-sm"
                  >
                    Confirm
                  </WriteButton>
                )}
                {selected.status === "CONFIRMED" && (
                  <button
                    type="button"
                    onClick={() => setEnrollOpen(true)}
                    className="btn-primary inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium"
                  >
                    <Link2 className="size-4" />
                    Enroll
                  </button>
                )}
              </div>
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
              <Input id="expectedName" value={expectedName} onChange={(e) => setExpectedName(e.target.value)} className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="expectedEmail">Personal email</Label>
              <Input id="expectedEmail" type="email" value={expectedEmail} onChange={(e) => setExpectedEmail(e.target.value)} className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="joiningDate">Joining date *</Label>
              <Input id="joiningDate" type="date" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="notes">Note</Label>
              <Input id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1.5" />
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
          createDescription="Enter the SCOT email and remaining staff details. Name and date of birth come from the onboarding form."
          submitLabel="Enroll"
          prefill={{
            firstName: selected.firstName ?? "",
            lastName: selected.lastName ?? "",
            fullName: selected.fullName ?? selected.displayName,
            dateOfBirth: selected.dateOfBirth ?? "",
            joinedAt: selected.joiningDate,
            personalEmail: selected.expectedEmail ?? "",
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
      <OffboardingPanel />
    </div>
  );
}
