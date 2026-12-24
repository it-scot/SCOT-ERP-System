"use client";

import { motion } from "framer-motion";
import { CalendarX2, ChevronDown, ChevronRight, Clock, Columns3, LogIn, LogOut } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRaiseAttendanceConcern, useSubmitAttendanceNote } from "@/hooks/use-attendance";
import {
  ATTENDANCE_STATUS_LABELS,
  formatAttendanceDate,
  formatClock,
  formatDurationMinutes,
  formatHours,
  formatMinutes,
  type AttendanceConcern,
  type AttendanceConcernKind,
  type AttendanceRecord,
  type AttendanceRegisterRecord,
} from "@/lib/attendance";
import type { Role } from "@/lib/users";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 12;
type SortKey = "date" | "status" | "otHours" | "lateMinutes" | "name";

type NoteDialog =
  | { mode: "ask"; row: AttendanceRecord | AttendanceRegisterRecord; kind: AttendanceConcernKind }
  | { mode: "submit"; concern: AttendanceConcern }
  | { mode: "view"; concerns: AttendanceConcern[] };

export function AttendanceTable({
  records,
  showStaff = false,
  canAskReason = false,
  canSubmitNote = false,
  actorUserId,
  actorRole,
  highlightDate = null,
  highlightFocus = null,
  emptyTitle = "No attendance records for this month",
  emptyHint = "Try another month, or check that attendance has been recorded.",
}: {
  records: AttendanceRecord[] | AttendanceRegisterRecord[];
  showStaff?: boolean;
  canAskReason?: boolean;
  canSubmitNote?: boolean;
  actorUserId?: string;
  actorRole?: Role;
  highlightDate?: string | null;
  highlightFocus?: string | null;
  emptyTitle?: string;
  emptyHint?: string;
}) {
  const [page, setPage] = useState(1);
  const [detailView, setDetailView] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<NoteDialog | null>(null);
  const [noteText, setNoteText] = useState("");
  const lastSubmit = useRef(0);
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const raiseConcern = useRaiseAttendanceConcern();
  const submitNote = useSubmitAttendanceNote();

  const sorted = useMemo(() => {
    const copy = records.filter((row) => {
      if (row.status !== "HOLIDAY") return true;
      return (
        Boolean(row.checkIn) ||
        Boolean(row.checkOut) ||
        (row.punches?.length ?? 0) > 0
      );
    });
    copy.sort((a, b) => {
      if (sortKey === "name") {
        const left = staffName(a);
        const right = staffName(b);
        return sortDir === "asc" ? left.localeCompare(right) : right.localeCompare(left);
      }
      if (sortKey === "date") {
        const left = a.date.slice(0, 10);
        const right = b.date.slice(0, 10);
        const cmp = sortDir === "asc" ? left.localeCompare(right) : right.localeCompare(left);
        if (cmp !== 0) return cmp;
        return staffName(a).localeCompare(staffName(b));
      }
      const left = sortKey === "status" ? a.status : a[sortKey];
      const right = sortKey === "status" ? b.status : b[sortKey];
      if (typeof left === "string" && typeof right === "string") {
        return sortDir === "asc" ? left.localeCompare(right) : right.localeCompare(left);
      }
      return sortDir === "asc"
        ? Number(left) - Number(right)
        : Number(right) - Number(left);
    });
    return copy;
  }, [records, sortDir, sortKey]);

  useEffect(() => {
    if (!highlightDate) {
      setPage(1);
    }
  }, [records, highlightDate]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rows = sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const colSpan = detailView ? (showStaff ? 12 : 9) : showStaff ? 8 : 6;

  // Jump to the matching page and scroll the highlighted row into view when arriving from a notification.
  const highlightedRowId = useMemo(() => {
    if (!highlightDate) return null;
    const match = sorted.find((row) => row.date.slice(0, 10) === highlightDate);
    return match?.id ?? null;
  }, [highlightDate, sorted]);

  useEffect(() => {
    if (!highlightedRowId) return;
    const index = sorted.findIndex((row) => row.id === highlightedRowId);
    if (index < 0) return;
    const targetPage = Math.floor(index / PAGE_SIZE) + 1;
    setPage(targetPage);
    const timer = window.setTimeout(() => {
      const el = rowRefs.current[highlightedRowId];
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [highlightedRowId, highlightFocus, sorted]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "name" ? "asc" : "desc");
    }
    setPage(1);
  };

  const openAsk = (row: AttendanceRecord | AttendanceRegisterRecord, kind: AttendanceConcernKind) => {
    setNoteText("");
    setDialog({ mode: "ask", row, kind });
  };

  const confirmAsk = async () => {
    if (!dialog || dialog.mode !== "ask" || !actorUserId || !actorRole) return;
    const now = Date.now();
    if (now - lastSubmit.current < 300) {
      toast.message("Please wait");
      return;
    }
    lastSubmit.current = now;
    try {
      await raiseConcern.mutateAsync({
        actorUserId,
        actorRole,
        userId: rowUserId(dialog.row),
        date: dialog.row.date.slice(0, 10),
        kind: dialog.kind,
        hrNote: noteText.trim() || undefined,
      });
      setDialog(null);
    } catch {
      // Mutation hook already toasts.
    }
  };

  const confirmNote = async () => {
    if (!dialog || dialog.mode !== "submit" || !actorUserId || !actorRole) return;
    const now = Date.now();
    if (now - lastSubmit.current < 300) {
      toast.message("Please wait");
      return;
    }
    lastSubmit.current = now;
    if (noteText.trim().length < 4) {
      toast.error("Add a short note");
      return;
    }
    try {
      await submitNote.mutateAsync({
        id: dialog.concern.id,
        payload: {
          actorUserId,
          actorRole,
          employeeNote: noteText.trim(),
        },
      });
      setDialog(null);
    } catch {
      // Mutation hook already toasts.
    }
  };

  if (records.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl border border-dashed border-slate-200 bg-white/80 px-6 py-16 text-center shadow-sm backdrop-blur-md dark:border-border dark:bg-card/80"
      >
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-muted dark:text-slate-400">
          <CalendarX2 className="size-6" />
        </span>
        <p className="mt-4 font-sans text-sm font-semibold tracking-tight text-slate-800 dark:text-slate-100">
          {emptyTitle}
        </p>
        <p className="mx-auto mt-1.5 max-w-sm font-sans text-xs text-slate-500 dark:text-slate-400">
          {emptyHint}
        </p>
      </motion.div>
    );
  }

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md transition-shadow duration-300 hover:shadow-md dark:border-border dark:bg-card/90"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/60 px-4 py-2.5 dark:border-border dark:bg-muted/30">
          <span className="font-sans text-xs font-medium text-slate-600 dark:text-slate-300">
            {detailView ? "Detail view" : "Simple view"} · {sorted.length} record
            {sorted.length === 1 ? "" : "s"}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={detailView}
            onClick={() => setDetailView((prev) => !prev)}
            className={cn(
              "inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border px-3 font-sans text-xs font-medium transition-all hover:scale-[1.02] active:scale-[0.98]",
              detailView
                ? "border-[#224c94]/40 bg-[#224c94]/10 text-[#071b3c] dark:border-[#f4b700]/50 dark:bg-[#f4b700]/15 dark:text-[#f4b700]"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-border dark:bg-card dark:text-slate-200 dark:hover:bg-muted/50",
            )}
          >
            <Columns3 className="size-3.5" />
            <span>Detail view</span>
            <span
              className={cn(
                "inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors",
                detailView
                  ? "bg-[#224c94] dark:bg-[#f4b700]"
                  : "bg-slate-300 dark:bg-slate-600",
              )}
            >
              <span
                className={cn(
                  "size-3 rounded-full bg-white shadow-xs transition-transform dark:bg-slate-950",
                  detailView ? "translate-x-3" : "translate-x-0",
                )}
              />
            </span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table
            className={cn(
              "w-full text-left",
              detailView
                ? showStaff
                  ? "min-w-[1280px]"
                  : "min-w-[980px]"
                : showStaff
                  ? "min-w-[960px]"
                  : "min-w-[740px]",
            )}
          >
            <thead className="border-b border-slate-200/80 bg-slate-50/90 text-xs text-slate-500 dark:border-border dark:bg-muted/50 dark:text-slate-400">
              <tr>
                {showStaff && <Th onClick={() => toggleSort("name")} active={sortKey === "name"} dir={sortDir}>Staff name</Th>}
                {showStaff && <Th>Staff ID</Th>}
                {showStaff && detailView && <Th>Department</Th>}
                <Th onClick={() => toggleSort("date")} active={sortKey === "date"} dir={sortDir}>Date</Th>
                <Th>Check-in</Th>
                <Th>Check-out</Th>
                <Th>In / Out Logs</Th>
                {detailView && <Th onClick={() => toggleSort("lateMinutes")} active={sortKey === "lateMinutes"} dir={sortDir}>Late arrival</Th>}
                {detailView && <Th>Early leave</Th>}
                {detailView && <Th onClick={() => toggleSort("otHours")} active={sortKey === "otHours"} dir={sortDir}>OT hours</Th>}
                <Th onClick={() => toggleSort("status")} active={sortKey === "status"} dir={sortDir}>Status</Th>
                <Th>Notes</Th>
              </tr>
            </thead>
            <tbody className="font-sans text-sm text-slate-700 dark:text-slate-300">
              {rows.map((row) => {
                const punches = row.punches ?? [];
                const hasPunches = punches.length > 0;
                const isExpanded = expandedId === row.id;
                const midCount = row.intermediateCount ?? Math.max(0, punches.length - (row.checkOut ? 2 : 1));
                const concerns = row.concerns ?? [];
                const offDayConcern = concerns.find((item) => item.kind === "OFF_DAY_PUNCH");
                const intermediateConcern = concerns.find((item) => item.kind === "INTERMEDIATE_TIME");
                const lateConcern = concerns.find((item) => item.kind === "LATE_ARRIVAL");
                const leavePunchConcern = concerns.find((item) => item.kind === "LEAVE_PUNCH");
                const absentConcern = concerns.find((item) => item.kind === "ABSENT");
                const pendingNote = concerns.find((item) => !item.submittedAt);
                const intermediateMins = row.intermediateMinutes ?? row.breakMinutes ?? 0;
                const needsLateReason = row.needsLateReason ?? row.lateMinutes > 0;
                const isHighlighted = highlightedRowId === row.id;

                return (
                  <Fragment key={row.id}>
                    <tr
                      ref={(el) => {
                        rowRefs.current[row.id] = el;
                      }}
                      className={cn(
                        "border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50/80 dark:border-border/60 dark:hover:bg-muted/30",
                        row.isOffDayPunch &&
                          "bg-amber-50/90 hover:bg-amber-50 dark:bg-amber-950/35 dark:hover:bg-amber-950/45 border-l-4 border-l-[#f4b700]",
                        row.isLeavePunch &&
                          !row.isOffDayPunch &&
                          "bg-violet-50/85 hover:bg-violet-50 dark:bg-violet-950/35 dark:hover:bg-violet-950/45 border-l-4 border-l-violet-500",
                        (row.needsIntermediateReason || row.status === "ABSENT") &&
                          !row.isOffDayPunch &&
                          !row.isLeavePunch &&
                          "bg-rose-50/80 hover:bg-rose-50 dark:bg-rose-950/30 dark:hover:bg-rose-950/40 border-l-4 border-l-rose-400",
                        isHighlighted &&
                          "bg-amber-50/95 ring-2 ring-inset ring-[#f4b700] dark:bg-amber-950/50",
                      )}
                    >
                      {showStaff && (
                        <td className="px-4 py-3 font-medium whitespace-nowrap text-slate-900 dark:text-slate-100">
                          {staffName(row)}
                        </td>
                      )}
                      {showStaff && (
                        <td className="px-4 py-3 tabular-nums">{staffId(row)}</td>
                      )}
                      {showStaff && detailView && (
                        <td className="px-4 py-3">{staffDepartment(row)}</td>
                      )}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div>{formatAttendanceDate(row.date)}</div>
                        {row.isOffDayPunch && (
                          <p className="font-sans text-[11px] font-medium text-amber-700 dark:text-amber-300">
                            Punch on non-working day
                          </p>
                        )}
                        {row.isLeavePunch && (
                          <p className="font-sans text-[11px] font-medium text-violet-700 dark:text-violet-300">
                            Punched on approved leave
                          </p>
                        )}
                        {row.status === "ABSENT" && (
                          <p className="font-sans text-[11px] font-medium text-rose-700 dark:text-rose-300">
                            Absent without leave
                          </p>
                        )}
                        {row.needsIntermediateReason && (
                          <p className="font-sans text-[11px] font-medium text-rose-700 dark:text-rose-300">
                            Intermediate out {formatDurationMinutes(intermediateMins)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums">{formatClock(row.checkIn)}</td>
                      <td className="px-4 py-3 tabular-nums">
                        <div>{formatClock(row.checkOut)}</div>
                        {row.otStatus === "CONFIRMED_OUT" && (
                          <span className="mt-1 inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-sans text-[10px] font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                            Confirmed out
                            {row.confirmedOutAt &&
                            row.checkOut &&
                            row.confirmedOutAt !== row.checkOut
                              ? ` · ${formatClock(row.confirmedOutAt)}`
                              : ""}
                          </span>
                        )}
                        {row.otStatus === "STILL_WORKING" && (
                          <span className="mt-1 inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 font-sans text-[10px] font-medium text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                            Still working
                          </span>
                        )}
                        {row.otStatus === "TENTATIVE_OUT" && (
                          <span className="mt-1 inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-sans text-[10px] font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                            Tentative out
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {hasPunches ? (
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : row.id)}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                              midCount > 0
                                ? "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-950/80"
                                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-border dark:bg-muted/60 dark:text-slate-300",
                            )}
                          >
                            {isExpanded ? (
                              <ChevronDown className="size-3.5" />
                            ) : (
                              <ChevronRight className="size-3.5" />
                            )}
                            <span>{punches.length} punch{punches.length === 1 ? "" : "es"}</span>
                            {midCount > 0 && (
                              <span className="rounded-full bg-blue-600/15 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800 dark:bg-blue-400/20 dark:text-blue-200">
                                +{midCount} mid
                              </span>
                            )}
                          </button>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500">—</span>
                        )}
                      </td>
                      {detailView && (
                        <td className="px-4 py-3 tabular-nums">{formatMinutes(row.lateMinutes)}</td>
                      )}
                      {detailView && (
                        <td className="px-4 py-3 tabular-nums">{formatMinutes(row.earlyLeaveMinutes)}</td>
                      )}
                      {detailView && (
                        <td className="px-4 py-3 tabular-nums">
                          {formatHours(row.otHours)}
                          {row.isDoubleOt && row.otHours > 0 && (
                            <span className="ml-1 font-sans text-[10px] text-amber-700 dark:text-amber-300">
                              2×
                            </span>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusPill status={ATTENDANCE_STATUS_LABELS[row.status]} />
                      </td>
                      <td className="px-4 py-3 align-middle">
                        <div className="flex min-w-[11rem] flex-col items-start gap-1.5">
                          {canAskReason && row.needsOffDayReason && !offDayConcern ? (
                            <button
                              type="button"
                              onClick={() => openAsk(row, "OFF_DAY_PUNCH")}
                              className="inline-flex h-7 w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-amber-200 bg-amber-50 px-2.5 font-sans text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-950/80"
                            >
                              Ask off-day reason
                            </button>
                          ) : null}
                          {canAskReason && row.needsIntermediateReason && !intermediateConcern ? (
                            <button
                              type="button"
                              onClick={() => openAsk(row, "INTERMEDIATE_TIME")}
                              className="inline-flex h-7 w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-rose-200 bg-rose-50 px-2.5 font-sans text-xs font-medium text-rose-800 transition-colors hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-950/80"
                            >
                              Ask intermediate reason
                            </button>
                          ) : null}
                          {canAskReason && needsLateReason && !lateConcern ? (
                            <button
                              type="button"
                              onClick={() => openAsk(row, "LATE_ARRIVAL")}
                              className="inline-flex h-7 w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-amber-200 bg-amber-50 px-2.5 font-sans text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-950/80"
                            >
                              Ask late reason
                            </button>
                          ) : null}
                          {canAskReason && row.isLeavePunch && !leavePunchConcern ? (
                            <button
                              type="button"
                              onClick={() => openAsk(row, "LEAVE_PUNCH")}
                              className="inline-flex h-7 w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-violet-200 bg-violet-50 px-2.5 font-sans text-xs font-medium text-violet-800 transition-colors hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/50 dark:text-violet-200 dark:hover:bg-violet-950/80"
                            >
                              Ask leave punch reason
                            </button>
                          ) : null}
                          {canAskReason && row.status === "ABSENT" && !absentConcern ? (
                            <button
                              type="button"
                              onClick={() => openAsk(row, "ABSENT")}
                              className="inline-flex h-7 w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-rose-200 bg-rose-50 px-2.5 font-sans text-xs font-medium text-rose-800 transition-colors hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-950/80"
                            >
                              Ask absent reason
                            </button>
                          ) : null}
                          {canSubmitNote && pendingNote ? (
                            <button
                              type="button"
                              onClick={() => {
                                setNoteText("");
                                setDialog({ mode: "submit", concern: pendingNote });
                              }}
                              className="inline-flex h-7 w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-lg bg-[#071b3c] px-2.5 font-sans text-xs font-medium text-white transition-colors hover:bg-[#0c2754] dark:bg-[#f4b700] dark:text-[#071b3c] dark:hover:bg-[#f4b700]/90"
                            >
                              Submit note
                            </button>
                          ) : null}
                          {concerns.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => setDialog({ mode: "view", concerns })}
                              className={cn(
                                "inline-flex h-7 w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border px-2.5 font-sans text-xs font-medium transition-colors",
                                pendingNote
                                  ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300 dark:hover:bg-amber-950/80"
                                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
                              )}
                            >
                              {pendingNote ? "Reason requested" : "View note"}
                            </button>
                          ) : !(
                              (canAskReason &&
                                ((row.needsOffDayReason && !offDayConcern) ||
                                  (row.needsIntermediateReason && !intermediateConcern) ||
                                  (needsLateReason && !lateConcern))) ||
                              (canSubmitNote && pendingNote)
                            ) ? (
                            <span className="text-slate-400 dark:text-slate-500">—</span>
                          ) : null}
                        </div>
                      </td>
                    </tr>

                    {isExpanded && hasPunches && (
                      <tr className="border-b border-slate-100 bg-slate-50/70 dark:border-border/60 dark:bg-muted/20">
                        <td colSpan={colSpan} className="px-4 py-3.5">
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                                <Clock className="size-3.5 text-[#224c94] dark:text-primary" />
                                All IN / OUT punches ({punches.length})
                              </span>
                              <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
                                <span>
                                  Worked:{" "}
                                  <strong className="font-semibold text-slate-900 dark:text-slate-100">
                                    {formatDurationMinutes(row.workedMinutes)}
                                  </strong>
                                </span>
                                {intermediateMins > 0 && (
                                  <span>
                                    Intermediate out:{" "}
                                    <strong className="font-semibold text-amber-700 dark:text-amber-300">
                                      {formatDurationMinutes(intermediateMins)}
                                    </strong>
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-2">
                              {punches.map((punch, idx) => {
                                const isFirst = idx === 0;
                                const isLast = idx === punches.length - 1 && punches.length >= 2;
                                return (
                                  <div
                                    key={`${punch.id}-${idx}`}
                                    className={cn(
                                      "inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs",
                                      isFirst
                                        ? "border-emerald-200 bg-emerald-50/90 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300"
                                        : isLast
                                          ? "border-amber-200 bg-amber-50/90 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-300"
                                          : "border-blue-200 bg-blue-50/80 text-blue-800 dark:border-blue-900/70 dark:bg-blue-950/40 dark:text-blue-300",
                                    )}
                                  >
                                    {isFirst ? (
                                      <LogIn className="size-3.5 shrink-0" />
                                    ) : isLast ? (
                                      <LogOut className="size-3.5 shrink-0" />
                                    ) : (
                                      <Clock className="size-3.5 shrink-0" />
                                    )}
                                    <span className="font-semibold">
                                      {isFirst ? "First IN" : isLast ? "Last OUT" : `Mid #${idx}`}
                                    </span>
                                    <span className="tabular-nums font-medium">
                                      {formatClock(punch.time)}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/40 px-4 py-3 dark:border-border dark:bg-muted/20">
          <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
            {sorted.length} rows · click a punch pill to view intermediate IN/OUT logs · gold rows are non-working day punches · rose rows have intermediate out over 20 minutes
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((value) => value - 1)}
              className="btn-outline h-8 rounded-lg px-3 text-xs disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <span className="font-sans text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {currentPage} / {pageCount}
            </span>
            <button
              type="button"
              disabled={currentPage >= pageCount}
              onClick={() => setPage((value) => value + 1)}
              className="btn-outline h-8 rounded-lg px-3 text-xs disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </motion.div>

      <Dialog open={Boolean(dialog)} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog?.mode === "ask"
                ? "Ask for a reason"
                : dialog?.mode === "submit"
                  ? "Submit attendance note"
                  : "Attendance notes"}
            </DialogTitle>
            <DialogDescription>
              {dialog?.mode === "ask"
                ? "The staff member will see this request on the same attendance row and can submit one note."
                : dialog?.mode === "submit"
                  ? "This note is saved with the row and cannot be edited after submit."
                  : "Notes stay with this attendance row and can be viewed at any time."}
            </DialogDescription>
          </DialogHeader>
          {dialog?.mode === "view" ? (
            <div className="max-h-[55dvh] space-y-5 overflow-y-auto pr-1">
              {dialog.concerns.map((concern) => (
                <div key={concern.id} className="space-y-3">
                  <div className="flex items-center justify-center">
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-0.5 font-sans text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                      {concernKindLabel(concern.kind)}
                    </span>
                  </div>

                  {/* HR / Requester bubble (left) */}
                  <div className="flex flex-col items-start">
                    <div className="mb-1 flex items-center gap-2 px-1 font-sans text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {concern.askedByName || "HR"}
                      </span>
                      <span className="tabular-nums">
                        {formatConcernTimestamp(concern.askedAt)}
                      </span>
                    </div>
                    <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-slate-200/90 bg-slate-100/90 px-3.5 py-2.5 font-sans text-sm leading-relaxed text-slate-800 shadow-xs dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100">
                      {concern.hrNote ? (
                        <p className="whitespace-pre-wrap">{concern.hrNote}</p>
                      ) : (
                        <p className="italic text-slate-500 dark:text-slate-400">
                          Requested a reason for {concernKindLabel(concern.kind).toLowerCase()}.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Employee bubble (right) */}
                  <div className="flex flex-col items-end">
                    {concern.employeeNote ? (
                      <>
                        <div className="mb-1 flex items-center gap-2 px-1 font-sans text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="tabular-nums">
                            {formatConcernTimestamp(concern.submittedAt)}
                          </span>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {concern.employeeName || "Employee"}
                          </span>
                        </div>
                        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#071b3c] px-3.5 py-2.5 font-sans text-sm leading-relaxed text-white shadow-xs dark:bg-[#224c94] dark:text-white">
                          <p className="whitespace-pre-wrap">{concern.employeeNote}</p>
                        </div>
                      </>
                    ) : (
                      <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-dashed border-amber-300 bg-amber-50/70 px-3.5 py-2 font-sans text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                        Waiting for employee response…
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid gap-3">
              {dialog?.mode === "submit" ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-slate-900/60">
                  <p className="font-sans text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {concernKindLabel(dialog.concern.kind)}
                  </p>
                  {dialog.concern.hrNote ? (
                    <p className="mt-1 font-sans text-xs text-slate-600 dark:text-slate-300">
                      HR note: {dialog.concern.hrNote}
                    </p>
                  ) : null}
                </div>
              ) : null}
              <label className="grid gap-1 font-sans text-xs text-slate-500 dark:text-slate-400">
                {dialog?.mode === "ask" ? "Optional HR note" : "Your note"}
                <textarea
                  value={noteText}
                  onChange={(event) => setNoteText(event.target.value)}
                  rows={4}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            </div>
          )}
          <DialogFooter>
            <button
              type="button"
              onClick={() => setDialog(null)}
              className="btn-outline h-9 cursor-pointer rounded-xl px-4 text-sm font-medium"
            >
              {dialog?.mode === "view" ? "Close" : "Cancel"}
            </button>
            {dialog?.mode === "ask" ? (
              <button
                type="button"
                disabled={raiseConcern.isPending}
                onClick={() => void confirmAsk()}
                className="h-9 cursor-pointer rounded-xl bg-[#071b3c] px-4 text-sm font-medium text-white transition-colors hover:bg-[#0c2754] disabled:opacity-60 dark:bg-[#f4b700] dark:text-[#071b3c] dark:hover:bg-[#f4b700]/90"
              >
                {raiseConcern.isPending ? "Sending…" : "Ask reason"}
              </button>
            ) : null}
            {dialog?.mode === "submit" ? (
              <button
                type="button"
                disabled={submitNote.isPending}
                onClick={() => void confirmNote()}
                className="h-9 cursor-pointer rounded-xl bg-[#071b3c] px-4 text-sm font-medium text-white transition-colors hover:bg-[#0c2754] disabled:opacity-60 dark:bg-[#f4b700] dark:text-[#071b3c] dark:hover:bg-[#f4b700]/90"
              >
                {submitNote.isPending ? "Saving…" : "Submit note"}
              </button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function concernKindLabel(kind: AttendanceConcernKind) {
  if (kind === "OFF_DAY_PUNCH") return "Off-day punch";
  if (kind === "LATE_ARRIVAL") return "Late arrival";
  if (kind === "LEAVE_PUNCH") return "Punched on approved leave";
  if (kind === "ABSENT") return "Absent without leave";
  return "Intermediate out time";
}

function formatConcernTimestamp(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function staffOf(row: AttendanceRecord | AttendanceRegisterRecord) {
  return "user" in row ? row.user : null;
}

function staffName(row: AttendanceRecord | AttendanceRegisterRecord) {
  const staff = staffOf(row);
  return staff ? formatStaffCardName(staff) : "—";
}

function staffId(row: AttendanceRecord | AttendanceRegisterRecord) {
  return staffOf(row)?.employeeId ?? "—";
}

function staffDepartment(row: AttendanceRecord | AttendanceRegisterRecord) {
  return staffOf(row)?.department?.name ?? "Unassigned";
}

function rowUserId(row: AttendanceRecord | AttendanceRegisterRecord) {
  return staffOf(row)?.id ?? row.userId;
}

function Th({
  children,
  onClick,
  active,
  dir,
}: {
  children: string;
  onClick?: () => void;
  active?: boolean;
  dir?: "asc" | "desc";
}) {
  if (!onClick) {
    return <th className="px-4 py-3 font-medium whitespace-nowrap">{children}</th>;
  }
  return (
    <th className="px-4 py-3 font-medium whitespace-nowrap">
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "inline-flex items-center gap-1 transition-colors hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer",
          active && "text-slate-900 dark:text-slate-100",
        )}
      >
        {children}
        {active ? <span className="text-[10px] opacity-70">{dir === "asc" ? "↑" : "↓"}</span> : null}
      </button>
    </th>
  );
}
