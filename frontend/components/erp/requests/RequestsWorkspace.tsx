"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Eye,
  FileBadge,
  FileCheck2,
  FileText,
  Handshake,
  HeartHandshake,
  Inbox,
  Loader2,
  Lock,
  LogOut,
  Paperclip,
  Search,
  ShieldCheck,
  Sparkles,
  Stamp,
  X,
} from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { HrMeetingPanel } from "@/components/erp/requests/HrMeetingPanel";
import { HrStaffRequestInbox } from "@/components/erp/requests/HrStaffRequestInbox";
import { OffboardingPanel } from "@/components/erp/onboarding/OffboardingPanel";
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
  useCreateHrMeeting,
  useCreateStaffRequest,
  useEligibility,
  useHrMeetingAvailability,
  useMyRequests,
  useResignations,
  useSubmitResignation,
  useWorkHandover,
} from "@/hooks/use-staff-requests";
import { downloadFromUrl, openFileInNewTab } from "@/lib/profile";
import { modalSheetFooterClass } from "@/lib/modal-sheet";
import {
  REQUEST_TYPE_LABELS,
  formatServiceDuration,
  type StaffRequestStatus,
  type StaffRequestType,
} from "@/lib/staff-requests";
import { cn } from "@/lib/utils";

const MY_REQUESTS_PAGE_SIZE = 10;

const MY_STATUS_BADGE: Record<StaffRequestStatus, string> = {
  PENDING:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
  COMPLETED:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200",
  CANCELLED:
    "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200",
};

const MY_STATUS_LABEL: Record<StaffRequestStatus, string> = {
  PENDING: "Pending HR",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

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
  const [mySearch, setMySearch] = useState("");
  const [myFilter, setMyFilter] = useState<"ALL" | "PENDING" | "COMPLETED" | "DOCS">("ALL");
  const [myPage, setMyPage] = useState(1);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [loadingFileKey, setLoadingFileKey] = useState<string | null>(null);
  const fileCacheRef = useRef<Map<string, { fileName: string; fileUrl: string }>>(
    new Map(),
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

  const myRequests = useMemo(() => mine.data?.requests ?? [], [mine.data?.requests]);
  const myStats = useMemo(() => {
    let pending = 0;
    let completed = 0;
    let docsCount = 0;
    for (const row of myRequests) {
      if (row.status === "PENDING") pending += 1;
      if (row.status === "COMPLETED") completed += 1;
      docsCount += row.documents?.length ?? 0;
    }
    return { total: myRequests.length, pending, completed, docsCount };
  }, [myRequests]);

  const filteredMyRequests = useMemo(() => {
    const q = mySearch.trim().toLowerCase();
    return myRequests.filter((row) => {
      if (myFilter === "PENDING" && row.status !== "PENDING") return false;
      if (myFilter === "COMPLETED" && row.status !== "COMPLETED") return false;
      if (myFilter === "DOCS" && (row.documents?.length ?? 0) === 0) return false;
      if (!q) return true;
      return [
        REQUEST_TYPE_LABELS[row.type],
        row.subject,
        row.addressedTo,
        row.purpose,
        ...(row.documents ?? []).map((doc) => doc.fileName),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [myFilter, myRequests, mySearch]);

  const myPageCount = Math.max(
    1,
    Math.ceil(filteredMyRequests.length / MY_REQUESTS_PAGE_SIZE),
  );
  const safeMyPage = Math.min(myPage, myPageCount);
  const pagedMyRequests = useMemo(
    () =>
      filteredMyRequests.slice(
        (safeMyPage - 1) * MY_REQUESTS_PAGE_SIZE,
        safeMyPage * MY_REQUESTS_PAGE_SIZE,
      ),
    [filteredMyRequests, safeMyPage],
  );

  const selectedRequest = useMemo(
    () =>
      selectedRequestId
        ? myRequests.find((row) => row.id === selectedRequestId) ?? null
        : null,
    [myRequests, selectedRequestId],
  );

  const upcomingHrMeeting = useMemo(() => {
    const todayKey = eligibility.data?.today ?? "";
    const meetings = mine.data?.hrMeetings ?? [];
    if (!todayKey) return meetings[0] ?? null;
    return (
      meetings.find((m) => m.meetingAt.slice(0, 10) >= todayKey) ?? null
    );
  }, [eligibility.data?.today, mine.data?.hrMeetings]);

  if (!userId || !role) {
    return <div className="h-40 animate-pulse rounded-2xl bg-muted" />;
  }

  const handleOpenHrDocument = async (
    fileId: string,
    fallbackName: string,
    mode: "view" | "download",
  ) => {
    const key = `${fileId}:${mode}`;
    if (loadingFileKey === key) return;
    setLoadingFileKey(key);
    try {
      let cached = fileCacheRef.current.get(fileId);
      if (!cached) {
        const fetched = await downloadStaffRequestFile(fileId, userId, role);
        cached = { fileName: fetched.fileName, fileUrl: fetched.fileUrl };
        fileCacheRef.current.set(fileId, cached);
      }
      if (mode === "view") {
        openFileInNewTab(cached.fileUrl, cached.fileName || fallbackName);
      } else {
        downloadFromUrl(cached.fileUrl, cached.fileName || fallbackName);
        toast.success("Download started");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not open document",
      );
    } finally {
      setLoadingFileKey((current) => (current === key ? null : current));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="People" title="Requests">
        <p className="max-w-xl font-sans text-xs text-slate-500 dark:text-slate-400">
          {view === "HR"
            ? "Review employee letter requests, upload completed signed letters, and track campus offboarding."
            : "Request official HR letters, preview & download signed HR documents, or schedule an HR discussion."}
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

          {/* Staff Request KPI Overview Strip */}
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StaffRequestKpi
              label="My Requests"
              value={myStats.total}
              sub="All submitted letter requests"
              icon={FileText}
              active={myFilter === "ALL"}
              onClick={() => {
                setMyFilter("ALL");
                setMyPage(1);
              }}
            />
            <StaffRequestKpi
              label="Pending with HR"
              value={myStats.pending}
              sub="Awaiting HR processing"
              icon={Clock3}
              tone="amber"
              active={myFilter === "PENDING"}
              onClick={() => {
                setMyFilter("PENDING");
                setMyPage(1);
              }}
            />
            <StaffRequestKpi
              label="Completed"
              value={myStats.completed}
              sub="Fulfilled by HR"
              icon={CheckCircle2}
              tone="emerald"
              active={myFilter === "COMPLETED"}
              onClick={() => {
                setMyFilter("COMPLETED");
                setMyPage(1);
              }}
            />
            <StaffRequestKpi
              label="HR Documents Ready"
              value={myStats.docsCount}
              sub="Signed letters available to view"
              icon={FileCheck2}
              tone="steel"
              active={myFilter === "DOCS"}
              onClick={() => {
                setMyFilter("DOCS");
                setMyPage(1);
              }}
            />
          </section>

          {/* Quick Request Launchpad */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                  Request an Official Letter
                </h2>
                <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  Select a letter type below. Once HR uploads your signed document, it appears below ready to preview &amp; download.
                </p>
              </div>
              {eligibility.data && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/90 px-3 py-1 text-[11px] font-medium text-slate-600 dark:border-border dark:bg-card dark:text-slate-300">
                  <Sparkles className="size-3.5 text-gold" />
                  Service tenure:{" "}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {formatServiceDuration(eligibility.data.serviceDuration)}
                  </strong>
                </span>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {LETTER_TYPES.map((item) => {
                const Icon = item.icon;
                const locked =
                  item.type === "SERVICE_LETTER" &&
                  !eligibility.data?.serviceLetterEligible;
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
                      "group relative flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-steel/40 hover:shadow-md active:translate-y-0 dark:border-border dark:bg-card/90 dark:hover:border-gold/40",
                      locked &&
                        "cursor-not-allowed opacity-60 hover:translate-y-0 hover:border-slate-200/80 hover:shadow-sm",
                    )}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="grid size-10 place-items-center rounded-xl bg-navy/8 text-steel transition-colors group-hover:bg-navy group-hover:text-white dark:bg-gold/15 dark:text-gold dark:group-hover:bg-gold dark:group-hover:text-navy">
                          <Icon className="size-5" />
                        </span>
                        {locked ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:border-border dark:bg-muted dark:text-slate-400">
                            <Lock className="size-3" />
                            1+ yr required
                          </span>
                        ) : (
                          <ArrowRight className="size-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-steel dark:group-hover:text-gold" />
                        )}
                      </div>
                      <p className="mt-3 font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </p>
                      <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
                        {item.text}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* HR Discussion / Resignation Banner */}
          {!mine.data?.resignation ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200/70 bg-gradient-to-r from-white via-white to-rose-50/60 p-4 shadow-sm dark:border-rose-900/50 dark:from-card dark:via-card dark:to-rose-950/20">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                  <LogOut className="size-5" />
                </span>
                <div>
                  <p className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                    HR Meeting &amp; Resignation Support
                  </p>
                  <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                    Book a private Boardroom meeting with HR Manager first, or submit a formal resignation request.
                  </p>
                  {upcomingHrMeeting && (
                    <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-steel dark:bg-blue-950/50 dark:text-primary">
                      <CalendarClock className="size-3.5" />
                      Scheduled HR Meeting:{" "}
                      {new Date(upcomingHrMeeting.meetingAt).toLocaleString("en-LK", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}{" "}
                      · {upcomingHrMeeting.location}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setResignStep("choice");
                  setResignOpen(true);
                }}
                className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
              >
                Meet HR / Resign
                <ArrowRight className="size-3.5" />
              </button>
            </div>
          ) : null}

          {/* Redesigned My Letter Requests & HR Uploaded Documents */}
          <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-border dark:bg-card/90 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-sans text-base font-bold text-slate-900 dark:text-slate-100">
                  My Letter Requests &amp; HR Documents
                </h2>
                <p className="mt-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
                  Track every letter request and preview or download signed documents uploaded by HR.
                </p>
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {filteredMyRequests.length} of {myRequests.length}
              </span>
            </div>

            {myRequests.length > 0 && (
              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={mySearch}
                    onChange={(event) => {
                      setMySearch(event.target.value);
                      setMyPage(1);
                    }}
                    placeholder="Search request type, subject, recipient, or file name…"
                    className="h-9 pl-9 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-muted/30 p-1 dark:border-border">
                  {(
                    [
                      { key: "ALL", label: "All" },
                      { key: "PENDING", label: "Pending" },
                      { key: "COMPLETED", label: "Completed" },
                      { key: "DOCS", label: "With Files" },
                    ] as const
                  ).map((pill) => (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => {
                        setMyFilter(pill.key);
                        setMyPage(1);
                      }}
                      className={cn(
                        "h-7 cursor-pointer rounded-lg px-2.5 text-xs font-medium transition-colors",
                        myFilter === pill.key
                          ? "bg-navy text-white shadow-sm dark:bg-gold dark:text-navy"
                          : "text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-card",
                      )}
                    >
                      {pill.label}
                    </button>
                  ))}
                  {(mySearch.trim() || myFilter !== "ALL") && (
                    <button
                      type="button"
                      onClick={() => {
                        setMySearch("");
                        setMyFilter("ALL");
                        setMyPage(1);
                      }}
                      className="grid size-7 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-white hover:text-slate-900 dark:hover:bg-card dark:hover:text-slate-100"
                      title="Clear filters"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {mine.isLoading ? (
              <div className="mt-4 space-y-2.5">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-20 animate-pulse rounded-xl bg-muted"
                  />
                ))}
              </div>
            ) : mine.isError ? (
              <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                Could not load your requests.
              </p>
            ) : myRequests.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-6 py-10 text-center dark:border-border">
                <FileText className="mx-auto size-8 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                  No letter requests yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Choose any letter card above to send your first request to HR.
                </p>
              </div>
            ) : filteredMyRequests.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-6 py-8 text-center dark:border-border">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  No requests match your current filter
                </p>
              </div>
            ) : (
              <>
                <ul className="mt-4 space-y-3">
                  {pagedMyRequests.map((row) => {
                    const docs = row.documents ?? [];
                    const hasDocs = docs.length > 0;
                    return (
                      <li
                        key={row.id}
                        className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white transition-all hover:border-steel/35 hover:shadow-sm dark:border-border dark:bg-card/80"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <span
                              className={cn(
                                "grid size-10 shrink-0 place-items-center rounded-xl",
                                row.status === "COMPLETED"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                                  : "bg-navy/8 text-steel dark:bg-primary/15 dark:text-primary",
                              )}
                            >
                              {hasDocs ? (
                                <FileCheck2 className="size-5" />
                              ) : (
                                <FileText className="size-5" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                                  {REQUEST_TYPE_LABELS[row.type]}
                                </p>
                                <span
                                  className={cn(
                                    "rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                                    MY_STATUS_BADGE[row.status],
                                  )}
                                >
                                  {MY_STATUS_LABEL[row.status]}
                                </span>
                                {hasDocs && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-gold/15 dark:text-gold">
                                    <Paperclip className="size-3" />
                                    {docs.length} HR document
                                    {docs.length === 1 ? "" : "s"} ready
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 truncate font-sans text-xs font-medium text-slate-700 dark:text-slate-200">
                                {row.subject}
                              </p>
                              <p className="mt-0.5 font-sans text-[11px] text-slate-500 dark:text-slate-400">
                                Addressed to{" "}
                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                  {row.addressedTo}
                                </span>{" "}
                                · Submitted{" "}
                                {new Date(row.createdAt).toLocaleString("en-LK", {
                                  dateStyle: "medium",
                                  timeStyle: "short",
                                })}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedRequestId(row.id)}
                            className="btn-outline inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium"
                          >
                            <Eye className="size-3.5" />
                            Details
                          </button>
                        </div>

                        {/* Attractive HR-Uploaded Document Attachment Strip */}
                        {hasDocs && (
                          <div className="border-t border-slate-100 bg-gradient-to-r from-emerald-50/60 via-slate-50/70 to-blue-50/50 px-4 py-3 dark:border-border dark:from-emerald-950/20 dark:via-muted/30 dark:to-blue-950/20">
                            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                              <FileCheck2 className="size-3.5" />
                              Signed HR Document{docs.length === 1 ? "" : "s"} Ready
                            </p>
                            <div className="grid gap-2 sm:grid-cols-2">
                              {docs.map((file) => {
                                const viewing =
                                  loadingFileKey === `${file.id}:view`;
                                const downloading =
                                  loadingFileKey === `${file.id}:download`;
                                return (
                                  <div
                                    key={file.id}
                                    className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-white/95 p-2.5 shadow-xs transition-shadow hover:shadow-sm dark:border-emerald-900/60 dark:bg-card"
                                  >
                                    <div className="flex min-w-0 items-center gap-2.5">
                                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-navy/8 text-steel dark:bg-gold/15 dark:text-gold">
                                        <FileText className="size-4" />
                                      </span>
                                      <div className="min-w-0">
                                        <p className="truncate font-sans text-xs font-semibold text-slate-900 dark:text-slate-100">
                                          {file.fileName}
                                        </p>
                                        <p className="font-sans text-[10px] text-slate-500 dark:text-slate-400">
                                          Uploaded{" "}
                                          {new Date(file.createdAt).toLocaleDateString(
                                            "en-LK",
                                            { dateStyle: "medium" },
                                          )}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={viewing}
                                        onClick={() =>
                                          void handleOpenHrDocument(
                                            file.id,
                                            file.fileName,
                                            "view",
                                          )
                                        }
                                        className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold disabled:opacity-50"
                                      >
                                        {viewing ? (
                                          <Loader2 className="size-3.5 animate-spin" />
                                        ) : (
                                          <Eye className="size-3.5" />
                                        )}
                                        View
                                      </button>
                                      <button
                                        type="button"
                                        disabled={downloading}
                                        onClick={() =>
                                          void handleOpenHrDocument(
                                            file.id,
                                            file.fileName,
                                            "download",
                                          )
                                        }
                                        className="btn-primary inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold disabled:opacity-50"
                                      >
                                        {downloading ? (
                                          <Loader2 className="size-3.5 animate-spin" />
                                        ) : (
                                          <Download className="size-3.5" />
                                        )}
                                        Download
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>

                {myPageCount > 1 && (
                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-border">
                    <span>
                      Page {safeMyPage} of {myPageCount} (
                      {filteredMyRequests.length} requests)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safeMyPage <= 1}
                        onClick={() => setMyPage((p) => Math.max(1, p - 1))}
                        className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs disabled:opacity-40"
                      >
                        <ChevronLeft className="size-3.5" />
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={safeMyPage >= myPageCount}
                        onClick={() =>
                          setMyPage((p) => Math.min(myPageCount, p + 1))
                        }
                        className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs disabled:opacity-40"
                      >
                        Next
                        <ChevronRight className="size-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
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

      {(view === "HR" || view === "ADMIN_LOGISTICS" || view === "DI") && (
        <OffboardingPanel />
      )}

      {view === "EMPLOYEE" && teamRows.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
            Team resignations
          </h2>
          {resignations.isLoading ? (
            <div className="h-24 animate-pulse rounded-2xl bg-muted" />
          ) : (
            teamRows.map((row) => (
              <div key={row.id} className="space-y-3">
                <ResignationProgress row={row} userId={userId} />
                <div className="flex flex-wrap gap-2">
                  {(row.status === "CONFIRMED" ||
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
                  {(row.status === "CONFIRMED" ||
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
        <DialogContent
          className={cn(
            resignStep === "choice"
              ? "overflow-hidden p-0 sm:max-w-xl"
              : resignStep === "meeting"
                ? "max-h-[90vh] overflow-y-auto sm:max-w-2xl"
                : "max-h-[90vh] overflow-y-auto sm:max-w-lg",
          )}
        >
          {resignStep === "choice" ? (
            <div>
              {/* Warm SCOT Branded Header */}
              <div className="relative overflow-hidden bg-gradient-to-br from-[#071b3c] via-[#13326b] to-[#224c94] px-6 py-6 text-white">
                <div className="flex items-start gap-4 pr-6">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/12 text-[#f4b700] ring-1 ring-white/20 backdrop-blur-sm">
                    <HeartHandshake className="size-6" />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-[#f4b700] uppercase">
                      SCOT Campus · People Care
                    </p>
                    <DialogTitle className="mt-1 font-sans text-xl font-bold text-white">
                      Before you resign
                    </DialogTitle>
                    <DialogDescription className="mt-2 font-sans text-xs leading-relaxed text-blue-100 sm:text-sm">
                      We truly value you as a member of our organization. Before proceeding with
                      your resignation, we would like to understand your decision. Is there any
                      concern or issue that we could help you resolve? We would appreciate the
                      opportunity to discuss it with you.
                    </DialogDescription>
                  </div>
                </div>
              </div>

              {/* Body & Action Choices */}
              <div className="space-y-4 p-6">
                <div className="grid gap-2 rounded-xl border border-slate-200/80 bg-muted/35 p-3 text-[11px] text-slate-600 sm:grid-cols-3 dark:border-border dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="size-4 shrink-0 text-steel dark:text-primary" />
                    <span>Confidential HR chat</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock3 className="size-4 shrink-0 text-steel dark:text-primary" />
                    <span>5-day withdrawal window</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CalendarClock className="size-4 shrink-0 text-steel dark:text-primary" />
                    <span>
                      Earliest exit:{" "}
                      <strong className="text-slate-800 dark:text-slate-100">
                        {eligibility.data?.earliestLastWorkingDay ?? "1 month"}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="grid gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setMeetingForm((current) => ({
                        ...current,
                        meetingDate: current.meetingDate || eligibility.data?.today || "",
                      }));
                      setResignStep("meeting");
                    }}
                    className="group flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border-2 border-navy/80 bg-navy/[0.04] p-4 text-left shadow-xs transition-all hover:border-navy hover:bg-navy/[0.08] hover:shadow-md dark:border-gold/70 dark:bg-gold/10 dark:hover:border-gold dark:hover:bg-gold/15"
                  >
                    <div className="flex items-start gap-3.5">
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-navy text-white shadow-sm dark:bg-gold dark:text-navy">
                        <CalendarClock className="size-5" />
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                            Meet with HR Manager
                          </span>
                          <span className="rounded-full bg-gold/30 px-2 py-0.5 text-[10px] font-bold tracking-wide text-amber-900 uppercase dark:bg-gold/25 dark:text-gold">
                            Recommended
                          </span>
                        </div>
                        <p className="mt-1 font-sans text-xs text-slate-600 dark:text-slate-300">
                          Book a private Boardroom meeting to talk through your concerns or explore solutions first.
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="size-4 shrink-0 text-navy transition-transform group-hover:translate-x-0.5 dark:text-gold" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setResignForm((current) => ({
                        ...current,
                        lastWorkingDay: eligibility.data?.earliestLastWorkingDay ?? "",
                        handoverDate: eligibility.data?.earliestLastWorkingDay ?? "",
                      }));
                      setResignStep("form");
                    }}
                    className="group flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border border-rose-200/90 bg-white p-4 text-left transition-all hover:border-rose-300 hover:bg-rose-50/50 dark:border-rose-900/60 dark:bg-card dark:hover:border-rose-800 dark:hover:bg-rose-950/25"
                  >
                    <div className="flex items-start gap-3.5">
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                        <LogOut className="size-5" />
                      </span>
                      <div>
                        <span className="block font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                          Proceed with resignation
                        </span>
                        <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
                          Continue to the formal resignation &amp; asset handover form.
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="size-4 shrink-0 text-rose-500 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setResignOpen(false)}
                    className="btn-outline h-9 cursor-pointer rounded-lg px-4 text-xs font-medium"
                  >
                    Cancel &amp; stay
                  </button>
                </div>
              </div>
            </div>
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
              <DialogFooter className={cn(modalSheetFooterClass, "sm:justify-between")}>
                <button
                  type="button"
                  onClick={() => setResignStep("choice")}
                  className="btn-outline h-10 w-full cursor-pointer rounded-xl px-4 text-sm font-medium sm:h-9 sm:w-auto sm:rounded-lg"
                >
                  Back
                </button>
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
              <DialogFooter className={cn(modalSheetFooterClass, "sm:justify-between")}>
                <button
                  type="button"
                  onClick={() => setResignStep("choice")}
                  className="btn-outline h-10 w-full cursor-pointer rounded-xl px-4 text-sm font-medium sm:h-9 sm:w-auto sm:rounded-lg"
                >
                  Back
                </button>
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

      {/* Employee Request Detail & HR Document Preview Dialog */}
      <Dialog
        open={Boolean(selectedRequest)}
        onOpenChange={(open) => !open && setSelectedRequestId(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          {selectedRequest && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle>
                    {REQUEST_TYPE_LABELS[selectedRequest.type]}
                  </DialogTitle>
                  <span
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                      MY_STATUS_BADGE[selectedRequest.status],
                    )}
                  >
                    {MY_STATUS_LABEL[selectedRequest.status]}
                  </span>
                </div>
                <DialogDescription>
                  Submitted{" "}
                  {new Date(selectedRequest.createdAt).toLocaleString("en-LK", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <dl className="grid gap-3 rounded-xl border border-slate-200/80 bg-muted/30 p-4 sm:grid-cols-2 dark:border-border">
                  <DetailItem
                    label="Addressed To"
                    value={selectedRequest.addressedTo}
                  />
                  <DetailItem
                    label="Subject"
                    value={selectedRequest.subject}
                  />
                  <DetailItem
                    label="Purpose"
                    value={selectedRequest.purpose}
                    wide
                  />
                  <DetailItem
                    label="Additional Information"
                    value={selectedRequest.additionalInfo?.trim() || "None"}
                    wide
                  />
                </dl>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    HR Issued Documents ({selectedRequest.documents?.length ?? 0})
                  </p>
                  {(selectedRequest.documents?.length ?? 0) === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-border">
                      HR has not uploaded a document for this request yet. You will receive an in-app notification as soon as it is ready.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {selectedRequest.documents?.map((file) => {
                        const viewing = loadingFileKey === `${file.id}:view`;
                        const downloading =
                          loadingFileKey === `${file.id}:download`;
                        return (
                          <div
                            key={file.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/20"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-navy/10 text-steel dark:bg-gold/15 dark:text-gold">
                                <FileCheck2 className="size-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                                  {file.fileName}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Uploaded{" "}
                                  {new Date(file.createdAt).toLocaleString(
                                    "en-LK",
                                    { dateStyle: "medium", timeStyle: "short" },
                                  )}
                                </p>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                disabled={viewing}
                                onClick={() =>
                                  void handleOpenHrDocument(
                                    file.id,
                                    file.fileName,
                                    "view",
                                  )
                                }
                                className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium disabled:opacity-50"
                              >
                                {viewing ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Eye className="size-3.5" />
                                )}
                                View
                              </button>
                              <button
                                type="button"
                                disabled={downloading}
                                onClick={() =>
                                  void handleOpenHrDocument(
                                    file.id,
                                    file.fileName,
                                    "download",
                                  )
                                }
                                className="btn-primary inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold disabled:opacity-50"
                              >
                                {downloading ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Download className="size-3.5" />
                                )}
                                Download
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StaffRequestKpi({
  label,
  value,
  sub,
  icon: Icon,
  tone = "navy",
  active,
  onClick,
}: {
  label: string;
  value: number;
  sub: string;
  icon: typeof FileText;
  tone?: "navy" | "amber" | "emerald" | "steel";
  active?: boolean;
  onClick?: () => void;
}) {
  const iconTone =
    tone === "amber"
      ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
      : tone === "emerald"
        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
        : tone === "steel"
          ? "bg-blue-50 text-steel dark:bg-blue-950/50 dark:text-primary"
          : "bg-navy/8 text-navy dark:bg-gold/15 dark:text-gold";
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex cursor-pointer items-center justify-between gap-3 rounded-2xl border bg-white/90 p-3.5 text-left shadow-sm transition-all hover:shadow-md dark:bg-card/90",
        active
          ? "border-navy ring-1 ring-navy/25 dark:border-gold dark:ring-gold/30"
          : "border-slate-200/80 dark:border-border",
      )}
    >
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <p className="mt-1 font-sans text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
          {value}
        </p>
        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
          {sub}
        </p>
      </div>
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-xl",
          iconTone,
        )}
      >
        <Icon className="size-5" />
      </span>
    </button>
  );
}

function DetailItem({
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
      <dt className="font-sans text-[11px] font-medium uppercase tracking-wide text-slate-500">
        {label}
      </dt>
      <dd className="mt-0.5 whitespace-pre-wrap font-sans text-xs text-slate-800 dark:text-slate-200">
        {value}
      </dd>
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
