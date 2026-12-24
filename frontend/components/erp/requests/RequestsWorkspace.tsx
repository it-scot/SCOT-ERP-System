"use client";

import Link from "next/link";
import {
  ArrowRight,
  FileBadge,
  FileText,
  Handshake,
  Inbox,
  LogOut,
  Stamp,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { HrMeetingPanel } from "@/components/erp/requests/HrMeetingPanel";
import { HrStaffRequestInbox } from "@/components/erp/requests/HrStaffRequestInbox";
import { ResignationProgress } from "@/components/erp/requests/ResignationProgress";
import { WriteButton } from "@/components/erp/WriteButton";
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
import { Textarea } from "@/components/ui/textarea";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  downloadStaffRequestFile,
  useConfirmHandover,
  useCreateHrMeeting,
  useCreateStaffRequest,
  useEligibility,
  useHrMeetingAvailability,
  useHandoverAssets,
  useMyRequests,
  useResignations,
  useSubmitResignation,
  useWorkHandover,
} from "@/hooks/use-staff-requests";
import { downloadFromUrl } from "@/lib/profile";
import { modalSheetFooterClass } from "@/lib/modal-sheet";
import {
  REQUEST_TYPE_LABELS,
  formatServiceDuration,
  type ResignationRecord,
  type StaffRequestType,
} from "@/lib/staff-requests";
import { cn } from "@/lib/utils";

const LETTER_TYPES: Array<{
  type: StaffRequestType;
  title: string;
  text: string;
  icon: typeof FileText;
}> = [
  {
    type: "SERVICE_LETTER",
    title: "Service Letter",
    text: "Available after one full year of service.",
    icon: FileBadge,
  },
  {
    type: "SERVICE_CONFIRMATION",
    title: "Service Confirmation",
    text: "Ask HR for a service confirmation letter.",
    icon: Stamp,
  },
  {
    type: "SALARY_CONFIRMATION",
    title: "Salary Confirmation",
    text: "Ask HR for a salary confirmation letter.",
    icon: FileText,
  },
  {
    type: "OTHER",
    title: "Other Requests",
    text: "Send a custom request to HR.",
    icon: Inbox,
  },
];

export function RequestsWorkspace() {
  const { view } = useDashboardView();
  const actor = useDashboardActor();
  const userId = actor.user?.id ?? null;
  const role = actor.user?.role ?? null;
  const isStaff = view === "EMPLOYEE" || view === "HOD" || view === "COO";

  const eligibility = useEligibility(isStaff ? userId : null);
  const mine = useMyRequests(isStaff ? userId : null);
  const resignations = useResignations(userId, role);
  const createRequest = useCreateStaffRequest();
  const meeting = useCreateHrMeeting();
  const resign = useSubmitResignation();
  const work = useWorkHandover();
  const handover = useConfirmHandover();

  const [letterType, setLetterType] = useState<StaffRequestType | null>(null);
  const [letterForm, setLetterForm] = useState({
    addressedTo: "",
    subject: "",
    purpose: "",
    additionalInfo: "",
  });
  const [resignOpen, setResignOpen] = useState(false);
  const [resignStep, setResignStep] = useState<"choice" | "meeting" | "form">("choice");
  const [meetingForm, setMeetingForm] = useState({
    meetingDate: "",
    meetingTime: "10:00",
    meetingEndTime: "11:00",
    reason: "",
  });
  const [resignForm, setResignForm] = useState({
    reason: "",
    lastWorkingDay: "",
    handoverDate: "",
    handoverTime: "10:00",
  });
  const [handoverTarget, setHandoverTarget] = useState<{
    row: ResignationRecord;
    kind: "admin" | "it";
  } | null>(null);
  const assetsQuery = useHandoverAssets(
    handoverTarget?.row.id ?? null,
    userId,
    handoverTarget?.kind ?? "admin",
    Boolean(handoverTarget),
  );
  const [assetState, setAssetState] = useState<Record<string, { returned: boolean; notes: string }>>(
    {},
  );
  const meetingAvailability = useHrMeetingAvailability(
    isStaff && resignOpen && resignStep === "meeting" ? userId : null,
    meetingForm.meetingDate || null,
  );
  const meetingBlockedReason = meetingAvailability.data?.blockedReason ?? null;
  const meetingBusy =
    Boolean(meetingBlockedReason) ||
    (meetingAvailability.data?.booked ?? []).some(
      (slot) =>
        Boolean(meetingForm.meetingTime) &&
        Boolean(meetingForm.meetingEndTime) &&
        meetingForm.meetingTime < slot.end &&
        meetingForm.meetingEndTime > slot.start,
    );

  const teamRows = useMemo(
    () => (resignations.data ?? []).filter((row) => row.userId !== userId && row.status !== "WITHDRAWN"),
    [resignations.data, userId],
  );

  if (!userId || !role) {
    return <div className="h-40 animate-pulse rounded-2xl bg-muted" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="People" title="Requests">
        <p className="max-w-xl font-sans text-xs text-slate-500 dark:text-slate-400">
          {view === "HR"
            ? "Review letter requests grouped by employee, upload the completed file, and follow offboarding."
            : "Submit employment letters, meet HR, or follow a resignation through offboarding."}
        </p>
      </PageHeader>

      {isStaff ? (
        <>
          {mine.data?.resignation ? (
            <ResignationProgress
              row={mine.data.resignation}
              userId={userId}
              showEmployeeActions
            />
          ) : null}

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {LETTER_TYPES.map((item) => {
              const Icon = item.icon;
              const locked =
                item.type === "SERVICE_LETTER" && !eligibility.data?.serviceLetterEligible;
              return (
                <button
                  key={item.type}
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    setLetterType(item.type);
                    setLetterForm({
                      addressedTo: "",
                      subject: item.title,
                      purpose: "",
                      additionalInfo: "",
                    });
                  }}
                  className={cn(
                    "rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm transition hover:scale-[1.02] hover:shadow-md active:scale-[0.98] dark:border-border dark:bg-card/90",
                    locked && "cursor-not-allowed opacity-60 hover:scale-100",
                  )}
                >
                  <Icon className="size-5 text-[#224c94] dark:text-primary" />
                  <p className="mt-3 font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </p>
                  <p className="mt-1 font-sans text-xs text-slate-500">{item.text}</p>
                  {item.type === "SERVICE_LETTER" && eligibility.data ? (
                    <p className="mt-2 font-sans text-[11px] text-slate-500">
                      Service: {formatServiceDuration(eligibility.data.serviceDuration)}
                    </p>
                  ) : null}
                </button>
              );
            })}
          </section>

          {!mine.data?.resignation ? (
            <button
              type="button"
              onClick={() => {
                setResignStep("choice");
                setResignOpen(true);
              }}
              className="flex w-full items-center gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm transition hover:scale-[1.01] dark:border-border dark:bg-card/90"
            >
              <LogOut className="size-5 text-rose-600" />
              <span>
                <span className="block font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                  Resignation Request
                </span>
                <span className="font-sans text-xs text-slate-500">
                  Talk with HR first, or submit a formal resignation.
                </span>
              </span>
            </button>
          ) : null}

          <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-border dark:bg-card/90">
            <h2 className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
              My letter requests
            </h2>
            {mine.isLoading ? (
              <div className="mt-3 h-20 animate-pulse rounded-xl bg-muted" />
            ) : mine.isError ? (
              <p className="mt-3 text-sm text-rose-600">Could not load your requests.</p>
            ) : (mine.data?.requests.length ?? 0) === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No letter requests yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-200/80 dark:divide-border">
                {mine.data?.requests.map((row) => (
                  <li key={row.id} className="space-y-2 py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                          {REQUEST_TYPE_LABELS[row.type]}
                        </p>
                        <p className="font-sans text-xs text-slate-500">{row.subject}</p>
                      </div>
                      <span
                        className={
                          row.status === "COMPLETED"
                            ? "rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                            : "rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                        }
                      >
                        {row.status === "COMPLETED" ? "Completed" : "Pending"}
                      </span>
                    </div>
                    {(row.documents?.length ?? 0) > 0 ? (
                      <ul className="space-y-1">
                        {row.documents?.map((file) => (
                          <li key={file.id}>
                            <button
                              type="button"
                              className="font-sans text-xs font-medium text-[#224c94] underline-offset-2 hover:underline dark:text-primary"
                              onClick={() => {
                                void (async () => {
                                  try {
                                    const downloaded = await downloadStaffRequestFile(
                                      file.id,
                                      userId,
                                      role,
                                    );
                                    downloadFromUrl(downloaded.fileUrl, downloaded.fileName);
                                    toast.success("Download started");
                                  } catch (error) {
                                    toast.error(
                                      error instanceof Error
                                        ? error.message
                                        : "Could not download document",
                                    );
                                  }
                                })();
                              }}
                            >
                              Download {file.fileName}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}

      {view === "HR" ? <HrStaffRequestInbox actorUserId={userId} actorRole={role} /> : null}

      {(view === "HOD" || view === "COO") && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-border dark:bg-card/90">
          <div>
            <h2 className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
              Team Onboarding &amp; Offboarding
            </h2>
            <p className="mt-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
              Department onboarding asset requests and team resignation work handovers live in the Onboarding/Offboarding tab.
            </p>
          </div>
          <Link
            href="/recruitment"
            className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
          >
            Open Onboarding/Offboarding
            <ArrowRight className="size-3.5" />
          </Link>
        </section>
      )}

      {(view === "HR" ||
        view === "ADMIN_LOGISTICS" ||
        view === "DI" ||
        (view === "EMPLOYEE" && teamRows.length > 0)) && (
        <section className="space-y-3">
          <h2 className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
            {view === "EMPLOYEE"
              ? "Team resignations"
              : "Offboarding queue"}
          </h2>
          {resignations.isLoading ? (
            <div className="h-24 animate-pulse rounded-2xl bg-muted" />
          ) : teamRows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500 dark:border-border">
              No resignation records to show.
            </p>
          ) : (
            teamRows.map((row) => (
              <div key={row.id} className="space-y-3">
                <ResignationProgress row={row} userId={userId} />
                <div className="flex flex-wrap gap-2">
                  {view === "EMPLOYEE" &&
                  (row.status === "CONFIRMED" ||
                    row.status === "COMPLETED" ||
                    row.status === "RESIGNED") &&
                  row.workHandoverStatus === "PENDING" ? (
                    <WriteButton
                      pending={work.isPending}
                      className="btn-primary h-9 rounded-lg px-3 text-xs font-medium"
                      onClick={async () => {
                        try {
                          await work.mutateAsync({
                            id: row.id,
                            actorUserId: userId,
                            actorRole: role,
                          });
                        } catch {
                          // toast already shown
                        }
                      }}
                    >
                      <Handshake className="size-3.5" />
                      Start work handover
                    </WriteButton>
                  ) : null}
                  {view === "EMPLOYEE" &&
                  (row.status === "CONFIRMED" ||
                    row.status === "COMPLETED" ||
                    row.status === "RESIGNED") &&
                  row.workHandoverStatus === "INITIATED" ? (
                    <WriteButton
                      pending={work.isPending}
                      className="btn-primary h-9 rounded-lg px-3 text-xs font-medium"
                      onClick={async () => {
                        try {
                          await work.mutateAsync({
                            id: row.id,
                            actorUserId: userId,
                            actorRole: role,
                            complete: true,
                          });
                        } catch {
                          // toast already shown
                        }
                      }}
                    >
                      Complete work handover
                    </WriteButton>
                  ) : null}
                  {view === "ADMIN_LOGISTICS" &&
                  (row.status === "CONFIRMED" ||
                    row.status === "COMPLETED" ||
                    row.status === "RESIGNED") &&
                  row.adminHandoverStatus !== "COMPLETED" ? (
                    <WriteButton
                      className="btn-primary h-9 rounded-lg px-3 text-xs font-medium"
                      onClick={() => {
                        setAssetState({});
                        setHandoverTarget({ row, kind: "admin" });
                      }}
                    >
                      Administration asset handover
                    </WriteButton>
                  ) : null}
                  {view === "DI" &&
                  (row.status === "CONFIRMED" ||
                    row.status === "COMPLETED" ||
                    row.status === "RESIGNED") &&
                  row.itHandoverStatus !== "COMPLETED" ? (
                    <WriteButton
                      className="btn-primary h-9 rounded-lg px-3 text-xs font-medium"
                      onClick={() => {
                        setAssetState({});
                        setHandoverTarget({ row, kind: "it" });
                      }}
                    >
                      IT asset handover
                    </WriteButton>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </section>
      )}

      <Dialog open={Boolean(letterType)} onOpenChange={(open) => !open && setLetterType(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{letterType ? REQUEST_TYPE_LABELS[letterType] : "Request"}</DialogTitle>
            <DialogDescription>HR will receive this request in the campus inbox.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="To whom should the letter be addressed?">
              <Input
                value={letterForm.addressedTo}
                onChange={(event) =>
                  setLetterForm((current) => ({ ...current, addressedTo: event.target.value }))
                }
              />
            </Field>
            <Field label="Subject">
              <Input
                value={letterForm.subject}
                onChange={(event) =>
                  setLetterForm((current) => ({ ...current, subject: event.target.value }))
                }
              />
            </Field>
            <Field label="Purpose">
              <Textarea
                value={letterForm.purpose}
                onChange={(event) =>
                  setLetterForm((current) => ({ ...current, purpose: event.target.value }))
                }
              />
            </Field>
            <Field label="Additional information">
              <Textarea
                value={letterForm.additionalInfo}
                onChange={(event) =>
                  setLetterForm((current) => ({ ...current, additionalInfo: event.target.value }))
                }
              />
            </Field>
          </div>
          <DialogFooter className={modalSheetFooterClass}>
            <WriteButton
              pending={createRequest.isPending}
              className="btn-primary h-11 w-full rounded-xl px-4 text-sm font-medium sm:h-9 sm:w-auto"
              onClick={async () => {
                if (!letterType) return;
                try {
                  await createRequest.mutateAsync({
                    userId,
                    type: letterType,
                    ...letterForm,
                  });
                  setLetterType(null);
                } catch {
                  // toast already shown
                }
              }}
            >
              Submit request
            </WriteButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={resignOpen} onOpenChange={setResignOpen}>
        <DialogContent className={resignStep === "meeting" ? "sm:max-w-2xl" : "sm:max-w-lg"}>
          {resignStep === "choice" ? (
            <>
              <DialogHeader>
                <DialogTitle>Before you resign</DialogTitle>
                <DialogDescription>
                  We truly value you as a member of our organization. Before proceeding with your
                  resignation, we would like to understand your decision. Is there any concern or
                  issue that we could help you resolve? We would appreciate the opportunity to
                  discuss it with you.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className={modalSheetFooterClass}>
                <WriteButton
                  className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm font-medium dark:border-border sm:h-9 sm:w-auto"
                  onClick={() => {
                    setMeetingForm((current) => ({
                      ...current,
                      meetingDate: current.meetingDate || eligibility.data?.today || "",
                    }));
                    setResignStep("meeting");
                  }}
                >
                  Meet with HR Manager
                </WriteButton>
                <WriteButton
                  className="btn-primary h-11 w-full rounded-xl px-4 text-sm font-medium sm:h-9 sm:w-auto"
                  onClick={() => {
                    setResignForm((current) => ({
                      ...current,
                      lastWorkingDay: eligibility.data?.earliestLastWorkingDay ?? "",
                      handoverDate: eligibility.data?.earliestLastWorkingDay ?? "",
                    }));
                    setResignStep("form");
                  }}
                >
                  Proceed with resignation
                </WriteButton>
              </DialogFooter>
            </>
          ) : null}

          {resignStep === "meeting" ? (
            <>
              <DialogHeader>
                <DialogTitle>Meet with HR Manager</DialogTitle>
                <DialogDescription>
                  Pick a free Boardroom time. Booked slots stay unavailable so the meeting does not clash with other reservations.
                </DialogDescription>
              </DialogHeader>
              <HrMeetingPanel
                actorUserId={userId}
                departmentName={actor.user?.department?.name}
                form={meetingForm}
                onChange={setMeetingForm}
              />
              <DialogFooter className={modalSheetFooterClass}>
                <WriteButton
                  pending={meeting.isPending}
                  disabled={
                    meetingBusy ||
                    !meetingForm.meetingDate ||
                    !meetingForm.reason.trim() ||
                    meetingForm.meetingEndTime <= meetingForm.meetingTime
                  }
                  className="btn-primary h-11 w-full rounded-xl px-4 text-sm font-medium sm:h-9 sm:w-auto"
                  onClick={async () => {
                    if (meetingBlockedReason) {
                      toast.error(meetingBlockedReason);
                      return;
                    }
                    if (meetingBusy) {
                      toast.error("That Boardroom time is already booked");
                      return;
                    }
                    try {
                      await meeting.mutateAsync({ userId, ...meetingForm });
                      setResignOpen(false);
                    } catch {
                      // toast already shown
                    }
                  }}
                >
                  Submit meeting request
                </WriteButton>
              </DialogFooter>
            </>
          ) : null}

          {resignStep === "form" ? (
            <>
              <DialogHeader>
                <DialogTitle>Resignation form</DialogTitle>
                <DialogDescription>
                  The earliest last working day is one calendar month from today
                  {eligibility.data ? ` (${eligibility.data.earliestLastWorkingDay})` : ""}.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <Field label="Reason for resignation">
                  <Textarea
                    value={resignForm.reason}
                    onChange={(event) =>
                      setResignForm((current) => ({ ...current, reason: event.target.value }))
                    }
                  />
                </Field>
                <Field label="Last working day">
                  <Input
                    type="date"
                    min={eligibility.data?.earliestLastWorkingDay}
                    value={resignForm.lastWorkingDay}
                    onChange={(event) =>
                      setResignForm((current) => ({ ...current, lastWorkingDay: event.target.value }))
                    }
                  />
                </Field>
                <Field label="Asset handover date">
                  <Input
                    type="date"
                    value={resignForm.handoverDate}
                    onChange={(event) =>
                      setResignForm((current) => ({ ...current, handoverDate: event.target.value }))
                    }
                  />
                </Field>
                <Field label="Asset handover time">
                  <select
                    className="h-10 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                    value={resignForm.handoverTime}
                    onChange={(event) =>
                      setResignForm((current) => ({ ...current, handoverTime: event.target.value }))
                    }
                  >
                    {(eligibility.data?.handoverSlots ?? ["10:00"]).map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <DialogFooter className={modalSheetFooterClass}>
                <WriteButton
                  pending={resign.isPending}
                  className="btn-primary h-11 w-full rounded-xl px-4 text-sm font-medium sm:h-9 sm:w-auto"
                  onClick={async () => {
                    try {
                      await resign.mutateAsync({ userId, ...resignForm });
                      setResignOpen(false);
                    } catch {
                      // toast already shown
                    }
                  }}
                >
                  Submit resignation request
                </WriteButton>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(handoverTarget)} onOpenChange={(open) => !open && setHandoverTarget(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {handoverTarget?.kind === "it" ? "IT asset handover" : "Administration asset handover"}
            </DialogTitle>
            <DialogDescription>
              Confirm every assigned asset has been returned, then submit.
            </DialogDescription>
          </DialogHeader>
          {assetsQuery.isLoading ? (
            <div className="h-24 animate-pulse rounded-xl bg-muted" />
          ) : (assetsQuery.data?.length ?? 0) === 0 ? (
            <p className="text-sm text-slate-500">No assigned assets in this category.</p>
          ) : (
            <ul className="space-y-3">
              {assetsQuery.data?.map((item) => {
                const state = assetState[item.assignmentId] ?? { returned: false, notes: "" };
                return (
                  <li
                    key={item.assignmentId}
                    className="rounded-xl border border-slate-200/80 p-3 dark:border-border"
                  >
                    <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.asset.assetCode} · {item.asset.name}
                    </p>
                    <p className="font-sans text-xs text-slate-500">
                      {item.asset.type} · {item.asset.brand} {item.asset.model}
                    </p>
                    <label className="mt-2 flex items-center gap-2 font-sans text-sm">
                      <input
                        type="checkbox"
                        checked={state.returned}
                        onChange={(event) =>
                          setAssetState((current) => ({
                            ...current,
                            [item.assignmentId]: { ...state, returned: event.target.checked },
                          }))
                        }
                      />
                      Returned
                    </label>
                    <Textarea
                      className="mt-2"
                      placeholder="Notes"
                      value={state.notes}
                      onChange={(event) =>
                        setAssetState((current) => ({
                          ...current,
                          [item.assignmentId]: { ...state, notes: event.target.value },
                        }))
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
          <DialogFooter className={modalSheetFooterClass}>
            <WriteButton
              pending={handover.isPending}
              className="btn-primary h-11 w-full rounded-xl px-4 text-sm font-medium sm:h-9 sm:w-auto"
              onClick={async () => {
                if (!handoverTarget) return;
                const rows = assetsQuery.data ?? [];
                const items = rows.map((item) => ({
                  assignmentId: item.assignmentId,
                  returned: assetState[item.assignmentId]?.returned ?? false,
                  notes: assetState[item.assignmentId]?.notes,
                }));
                if (items.some((item) => !item.returned)) {
                  toast.error("Mark every asset as returned");
                  return;
                }
                try {
                  await handover.mutateAsync({
                    id: handoverTarget.row.id,
                    actorUserId: userId,
                    actorRole: role,
                    kind: handoverTarget.kind,
                    items,
                  });
                  setHandoverTarget(null);
                } catch {
                  // toast already shown
                }
              }}
            >
              Submit handover confirmation
            </WriteButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
