"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Archive,
  ArrowLeftRight,
  Bell,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Edit3,
  FileSpreadsheet,
  Filter,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { BookCover } from "@/components/erp/library/BookCover";
import { BookFormDialog } from "@/components/erp/library/BookFormDialog";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { TabNotificationBell } from "@/components/erp/notifications/TabNotificationBell";
import { WriteButton } from "@/components/erp/WriteButton";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDepartments } from "@/hooks/use-departments";
import {
  useDeleteLibraryBook,
  useHandoverLibraryLoan,
  useLibraryBooks,
  useLibraryRecords,
  useManageLibraryLoans,
  useRejectLibraryLoan,
  useReturnLibraryLoan,
} from "@/hooks/use-library";
import { useSubTabNotificationCounts } from "@/hooks/use-tab-notification-bells";
import { addDateKey, colomboDateKey } from "@/lib/bookings";
import { isLibrarianUser } from "@/lib/dashboard-view";
import {
  formatLibraryDate,
  type LibraryBook,
  type LibraryLoan,
} from "@/lib/library";
import { downloadLibraryRecordsExcel } from "@/lib/library-excel";
import { cn } from "@/lib/utils";

type ManageTab = "books" | "borrow" | "records";

function diffDays(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00.000Z`).getTime();
  const b = new Date(`${toIso}T00:00:00.000Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function ManageLibraryWorkspace() {
  const searchParams = useSearchParams();
  const paramTab = searchParams.get("tab");
  const initialTab: ManageTab =
    paramTab === "borrow" || paramTab === "records" ? paramTab : "books";
  const [pickedTab, setPickedTab] = useState<ManageTab | null>(null);
  const tab = pickedTab ?? initialTab;

  const actor = useDashboardActor();
  const { view } = useDashboardView();
  const isLibrarian = isLibrarianUser(actor.user);
  const subTabCounts = useSubTabNotificationCounts(actor.user?.id ?? null, view);

  // Book Mgt filters & modal state
  const [bookSearch, setBookSearch] = useState("");
  const [bookCategory, setBookCategory] = useState("ALL");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<LibraryBook | null>(null);

  // Borrow / Return filters & modal state
  const [loanStatusFilter, setLoanStatusFilter] = useState("ALL");
  const [loanSearch, setLoanSearch] = useState("");
  const [handoverTarget, setHandoverTarget] = useState<LibraryLoan | null>(null);
  const [returnTarget, setReturnTarget] = useState<LibraryLoan | null>(null);
  const [rejectTarget, setRejectTarget] = useState<LibraryLoan | null>(null);

  // Records filters & export
  const [dateMode, setDateMode] = useState<"range" | "single">("range");
  const [singleDate, setSingleDate] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [deptId, setDeptId] = useState("ALL");
  const [empNo, setEmpNo] = useState("");
  const [recordStatus, setRecordStatus] = useState("ALL");
  const [recordSearch, setRecordSearch] = useState("");
  const [exporting, setExporting] = useState(false);

  const departmentsQuery = useDepartments();
  const booksQuery = useLibraryBooks(
    { search: bookSearch, category: bookCategory, includeArchived },
    Boolean(actor.user?.id) && isLibrarian,
  );
  const manageLoansQuery = useManageLibraryLoans(
    { status: loanStatusFilter, search: loanSearch },
    Boolean(actor.user?.id) && isLibrarian,
  );
  const recordsQuery = useLibraryRecords(
    {
      status: recordStatus,
      date: dateMode === "single" ? singleDate || undefined : undefined,
      from: dateMode === "range" ? fromDate || undefined : undefined,
      to: dateMode === "range" ? toDate || undefined : undefined,
      departmentId: deptId,
      employeeNo: empNo.trim() || undefined,
      search: recordSearch.trim() || undefined,
    },
    Boolean(actor.user?.id) && isLibrarian && tab === "records",
  );

  const deleteBook = useDeleteLibraryBook();

  const departments = useMemo(
    () =>
      (departmentsQuery.data ?? [])
        .filter((d) => d.isActive)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [departmentsQuery.data],
  );

  if (actor.user && !isLibrarian) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Campus Library" title="Manage Library" />
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-8 text-center dark:border-rose-900 dark:bg-rose-950/30">
          <ShieldAlert className="mx-auto size-10 text-rose-600 dark:text-rose-400" />
          <h2 className="mt-3 font-sans text-base font-bold text-slate-900 dark:text-slate-100">
            Librarian Access Only
          </h2>
          <p className="mt-1 font-sans text-xs text-slate-600 dark:text-slate-300">
            Library management is restricted to the Campus Librarian (Emp No 147).
          </p>
          <Link
            href="/library"
            className="btn-primary mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold"
          >
            Go to Library Catalog
          </Link>
        </div>
      </div>
    );
  }

  const books = booksQuery.data?.books ?? [];
  const categories = booksQuery.data?.categories ?? [];
  const loans = manageLoansQuery.data?.items ?? [];
  const loanSummary = manageLoansQuery.data?.summary;
  const records = recordsQuery.data?.items ?? [];
  const recordSummary = recordsQuery.data?.summary;

  const hasRecordFilters =
    Boolean(singleDate) ||
    Boolean(fromDate) ||
    Boolean(toDate) ||
    deptId !== "ALL" ||
    Boolean(empNo.trim()) ||
    recordStatus !== "ALL" ||
    Boolean(recordSearch.trim());

  const resetRecordFilters = () => {
    setSingleDate("");
    setFromDate("");
    setToDate("");
    setDeptId("ALL");
    setEmpNo("");
    setRecordStatus("ALL");
    setRecordSearch("");
  };

  const handleDownloadExcel = async () => {
    if (!recordsQuery.data || recordsQuery.data.items.length === 0) {
      toast.error("No transaction records match the selected filters");
      return;
    }
    setExporting(true);
    try {
      const deptLabel =
        deptId === "ALL"
          ? "All Departments"
          : departments.find((d) => d.id === deptId)?.name ?? "Selected Department";
      await downloadLibraryRecordsExcel(recordsQuery.data, deptLabel);
      toast.success(
        `Exported ${recordsQuery.data.items.length} library record${recordsQuery.data.items.length === 1 ? "" : "s"} to Excel`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not generate Excel report",
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Librarian Console · Emp 147" title="Manage Library">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/library"
            className="btn-outline inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium"
          >
            <BookOpen className="size-3.5" />
            Employee View
          </Link>
          <button
            type="button"
            onClick={() => {
              setEditingBook(null);
              setFormOpen(true);
            }}
            className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
          >
            <Plus className="size-3.5" />
            Add Book
          </button>
        </div>
      </PageHeader>

      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ManageKpi
          icon={BookOpen}
          label="Catalog Titles"
          value={booksQuery.data?.summary.totalTitles ?? 0}
          sub={`${booksQuery.data?.summary.availableCopies ?? 0} / ${booksQuery.data?.summary.totalCopies ?? 0} copies available`}
          tone="bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
        />
        <ManageKpi
          icon={Clock}
          label="Pending Requests"
          value={loanSummary?.pendingRequests ?? 0}
          sub="Ready for handover"
          tone="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"
          highlight={(loanSummary?.pendingRequests ?? 0) > 0}
        />
        <ManageKpi
          icon={ArrowLeftRight}
          label="Currently Borrowed"
          value={loanSummary?.activeIssued ?? 0}
          sub={`${loanSummary?.dueTomorrow ?? 0} due tomorrow`}
          tone="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
        />
        <ManageKpi
          icon={AlertTriangle}
          label="Overdue Books"
          value={loanSummary?.overdue ?? 0}
          sub={`${loanSummary?.returnedTotal ?? 0} completed returns`}
          tone={
            (loanSummary?.overdue ?? 0) > 0
              ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
              : "bg-slate-100 text-slate-600 dark:bg-muted dark:text-slate-300"
          }
          highlight={(loanSummary?.overdue ?? 0) > 0}
        />
      </div>

      {/* 3 Sub-Menu Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/80 pb-3 dark:border-border">
        <button
          type="button"
          onClick={() => setPickedTab("books")}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-all",
            tab === "books"
              ? "bg-navy text-white shadow-sm dark:bg-gold dark:text-navy"
              : "bg-card text-slate-600 ring-1 ring-slate-200 hover:bg-muted dark:text-slate-300 dark:ring-border",
          )}
        >
          <BookOpen className="size-3.5" />
          Book Mgt
          <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] tabular-nums">
            {books.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setPickedTab("borrow")}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-all",
            tab === "borrow"
              ? "bg-navy text-white shadow-sm dark:bg-gold dark:text-navy"
              : "bg-card text-slate-600 ring-1 ring-slate-200 hover:bg-muted dark:text-slate-300 dark:ring-border",
          )}
        >
          <ArrowLeftRight className="size-3.5" />
          Borrow / Return
          <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] tabular-nums">
            {(loanSummary?.pendingRequests ?? 0) + (loanSummary?.activeIssued ?? 0)}
          </span>
          {(subTabCounts["library-manage:borrow"] ?? 0) > 0 && (
            <TabNotificationBell count={subTabCounts["library-manage:borrow"] ?? 0} />
          )}
        </button>

        <button
          type="button"
          onClick={() => setPickedTab("records")}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-all",
            tab === "records"
              ? "bg-navy text-white shadow-sm dark:bg-gold dark:text-navy"
              : "bg-card text-slate-600 ring-1 ring-slate-200 hover:bg-muted dark:text-slate-300 dark:ring-border",
          )}
        >
          <FileSpreadsheet className="size-3.5" />
          Records
        </button>
      </div>

      {/* ────────────────── TAB 1: BOOK MANAGEMENT ────────────────── */}
      {tab === "books" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={bookSearch}
                onChange={(e) => setBookSearch(e.target.value)}
                placeholder="Search code, title, author, ISBN…"
                className="h-9 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-xs outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <select
              value={bookCategory}
              onChange={(e) => setBookCategory(e.target.value)}
              aria-label="Filter books by category"
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring sm:w-48"
            >
              <option value="ALL">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <label
              className={cn(
                "inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-medium",
                includeArchived
                  ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                  : "border-slate-200 bg-card text-slate-700 hover:bg-muted dark:border-border dark:text-slate-200",
              )}
            >
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
                className="sr-only"
              />
              <Archive className="size-3.5" />
              Show archived
            </label>
          </div>

          {booksQuery.isLoading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted" />
              ))}
            </div>
          ) : books.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-14 text-center dark:border-border dark:bg-card/70">
              <BookOpen className="mx-auto size-10 text-slate-400" />
              <p className="mt-3 font-sans text-sm font-semibold text-slate-800 dark:text-slate-100">
                No books in the catalog yet
              </p>
              <p className="mt-1 font-sans text-xs text-slate-500">
                Click &ldquo;Add Book&rdquo; to add books with cover images, descriptions, and available quantities.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {books.map((book) => (
                <div
                  key={book.id}
                  className={cn(
                    "flex flex-col gap-3 rounded-2xl border bg-white/90 p-4 shadow-sm sm:flex-row sm:items-start dark:bg-card/90",
                    !book.isActive
                      ? "border-slate-200/70 opacity-65 dark:border-border/60"
                      : "border-slate-200/80 dark:border-border",
                  )}
                >
                  <BookCover
                    title={book.title}
                    author={book.author}
                    category={book.category}
                    coverImageUrl={book.coverImageUrl}
                    size="thumb"
                    dull={!book.isActive}
                    className="h-20 w-15"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-semibold text-steel dark:text-primary">
                        {book.bookCode}
                      </span>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                        {book.category}
                      </span>
                      {!book.isActive && (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          Archived
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 truncate font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                      {book.title}
                    </h3>
                    <p className="truncate font-sans text-xs text-slate-500">
                      {book.author}
                      {book.shelfLocation ? ` · ${book.shelfLocation}` : ""}
                    </p>
                    {book.description && (
                      <p className="mt-1 line-clamp-2 font-sans text-xs text-slate-600 dark:text-slate-300">
                        {book.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-border/60">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold",
                            book.availableQty > 0
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
                          )}
                        >
                          {book.availableQty} / {book.totalQty} avail
                        </span>
                        {book.issuedQty > 0 && (
                          <span className="text-[11px] text-slate-500">
                            {book.issuedQty} borrowed
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBook(book);
                            setFormOpen(true);
                          }}
                          className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium"
                        >
                          <Edit3 className="size-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={deleteBook.isPending || book.issuedQty > 0}
                          title={
                            book.issuedQty > 0
                              ? "Return all borrowed copies first"
                              : "Remove or archive book"
                          }
                          onClick={() => deleteBook.mutate(book.id)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ────────────────── TAB 2: BORROW / RETURN ────────────────── */}
      {tab === "borrow" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={loanSearch}
                onChange={(e) => setLoanSearch(e.target.value)}
                placeholder="Search employee name, Emp No, book…"
                className="h-9 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-xs outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-muted p-1">
              {(
                [
                  { id: "ALL", label: "All Active" },
                  { id: "REQUESTED", label: `Requests (${loanSummary?.pendingRequests ?? 0})` },
                  { id: "ISSUED", label: `Borrowed (${loanSummary?.activeIssued ?? 0})` },
                  { id: "OVERDUE", label: `Overdue (${loanSummary?.overdue ?? 0})` },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setLoanStatusFilter(pill.id)}
                  className={cn(
                    "cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                    loanStatusFilter === pill.id
                      ? "bg-card text-slate-900 shadow-xs dark:text-slate-100"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
                  )}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {manageLoansQuery.isLoading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />
              ))}
            </div>
          ) : loans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-14 text-center dark:border-border dark:bg-card/70">
              <BookOpenCheck className="mx-auto size-10 text-slate-400" />
              <p className="mt-3 font-sans text-sm font-semibold text-slate-800 dark:text-slate-100">
                No active borrow requests or issued books
              </p>
              <p className="mt-1 font-sans text-xs text-slate-500">
                When employees request books from their Library screen, they will appear here for handover and return completion.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {loans.map((loan) => (
                <div
                  key={loan.id}
                  className={cn(
                    "flex flex-col gap-4 rounded-2xl border bg-white/95 p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between dark:bg-card/95",
                    loan.isOverdue
                      ? "border-rose-300 dark:border-rose-800"
                      : loan.status === "REQUESTED"
                        ? "border-indigo-200 dark:border-indigo-900/70"
                        : "border-slate-200/80 dark:border-border",
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <BookCover
                      title={loan.book.title}
                      coverImageUrl={loan.book.coverImageUrl}
                      size="thumb"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-semibold text-slate-500">
                          {loan.loanNo}
                        </span>
                        <LoanStatusBadge loan={loan} />
                        {loan.isDueTomorrow && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-200">
                            <Bell className="size-2.5" />
                            Due Tomorrow
                          </span>
                        )}
                      </div>
                      <p className="mt-1 truncate font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                        {loan.book.title}{" "}
                        <span className="font-mono text-xs font-normal text-slate-500">
                          ({loan.book.bookCode})
                        </span>
                      </p>
                      <p className="mt-0.5 break-words font-sans text-xs text-slate-600 dark:text-slate-300">
                        <strong>{loan.employeeName}</strong>
                        {loan.employeeNo ? ` · Emp ${loan.employeeNo}` : ""}
                        {loan.departmentName ? ` · ${loan.departmentName}` : ""}
                      </p>
                      <p className="mt-1 font-sans text-[11px] text-slate-500">
                        {loan.status === "REQUESTED" ? (
                          <>
                            Requested {formatLibraryDate(loan.requestedAt)} · Stock:{" "}
                            <strong>
                              {loan.book.availableQty}/{loan.book.totalQty}
                            </strong>
                            {loan.requestNotes ? ` · "${loan.requestNotes}"` : ""}
                          </>
                        ) : (
                          <>
                            Handed over {formatLibraryDate(loan.handoverDate)} · Return due{" "}
                            <strong
                              className={cn(
                                loan.isOverdue && "text-rose-600 dark:text-rose-400",
                              )}
                            >
                              {formatLibraryDate(loan.dueDate)}
                            </strong>
                            {loan.durationDays ? ` (${loan.durationDays}d)` : ""}
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {loan.status === "REQUESTED" ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setRejectTarget(loan)}
                          className="btn-outline inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-rose-700 hover:border-rose-300 hover:bg-rose-50 dark:text-rose-300"
                        >
                          <XCircle className="size-3.5" />
                          Decline
                        </button>
                        <button
                          type="button"
                          disabled={loan.book.availableQty <= 0}
                          onClick={() => setHandoverTarget(loan)}
                          className="btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-4 text-xs font-semibold disabled:opacity-50"
                        >
                          <BookOpenCheck className="size-3.5" />
                          Handover Book
                        </button>
                      </>
                    ) : loan.status === "ISSUED" ? (
                      <button
                        type="button"
                        onClick={() => setReturnTarget(loan)}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="size-3.5" />
                        Return Complete
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ────────────────── TAB 3: RECORDS & EXCEL EXPORT ────────────────── */}
      {tab === "records" && (
        <section className="space-y-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-border dark:bg-card/90">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Filter className="size-3.5 text-steel dark:text-primary" />
                Filter Borrow &amp; Return Transactions
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {hasRecordFilters && (
                  <button
                    type="button"
                    onClick={resetRecordFilters}
                    className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium"
                  >
                    <RotateCcw className="size-3" />
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  disabled={exporting || recordsQuery.isLoading || records.length === 0}
                  onClick={() => void handleDownloadExcel()}
                  className="btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold disabled:opacity-50"
                >
                  {exporting ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="size-3.5" />
                  )}
                  Download Excel (.xlsx)
                </button>
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {/* Date mode switcher */}
              <div className="flex items-center gap-1 rounded-lg bg-muted p-1">
                <button
                  type="button"
                  onClick={() => {
                    setDateMode("range");
                    setSingleDate("");
                  }}
                  className={cn(
                    "h-7 flex-1 cursor-pointer rounded-md text-xs font-medium",
                    dateMode === "range"
                      ? "bg-card text-slate-900 shadow-xs dark:text-slate-100"
                      : "text-slate-500",
                  )}
                >
                  Date Range
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDateMode("single");
                    setFromDate("");
                    setToDate("");
                  }}
                  className={cn(
                    "h-7 flex-1 cursor-pointer rounded-md text-xs font-medium",
                    dateMode === "single"
                      ? "bg-card text-slate-900 shadow-xs dark:text-slate-100"
                      : "text-slate-500",
                  )}
                >
                  Specific Date
                </button>
              </div>

              {dateMode === "single" ? (
                <input
                  type="date"
                  value={singleDate}
                  onChange={(e) => setSingleDate(e.target.value)}
                  aria-label="Specific date"
                  className="h-9 w-full rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring"
                />
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    aria-label="From date"
                    className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring"
                  />
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    aria-label="To date"
                    className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              )}

              <select
                value={deptId}
                onChange={(e) => setDeptId(e.target.value)}
                aria-label="Filter by department"
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={empNo}
                onChange={(e) => setEmpNo(e.target.value)}
                placeholder="Employee No (e.g. 147)"
                className="h-9 w-full rounded-lg border border-input bg-card px-3 font-mono text-xs outline-none focus:ring-2 focus:ring-ring"
              />

              <select
                value={recordStatus}
                onChange={(e) => setRecordStatus(e.target.value)}
                aria-label="Filter by status"
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="ALL">All Statuses</option>
                <option value="REQUESTED">Requested</option>
                <option value="ISSUED">Issued (Borrowed)</option>
                <option value="OVERDUE">Overdue</option>
                <option value="RETURNED">Returned (Complete)</option>
                <option value="REJECTED">Declined</option>
                <option value="CANCELLED">Cancelled</option>
              </select>

              <div className="relative sm:col-span-2 lg:col-span-3">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={recordSearch}
                  onChange={(e) => setRecordSearch(e.target.value)}
                  placeholder="Search loan no, employee name, book title, author, book code…"
                  className="h-9 w-full rounded-lg border border-input bg-card pr-3 pl-8 text-xs outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            </div>

            {recordSummary && (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-[11px] dark:border-border/60">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Total: {recordSummary.total}
                </span>
                <span className="text-slate-300">|</span>
                <span className="text-indigo-600 dark:text-indigo-300">
                  Requested: {recordSummary.requested}
                </span>
                <span className="text-blue-600 dark:text-blue-300">
                  Issued: {recordSummary.issued}
                </span>
                <span className="text-rose-600 dark:text-rose-300">
                  Overdue: {recordSummary.overdue}
                </span>
                <span className="text-emerald-600 dark:text-emerald-300">
                  Returned: {recordSummary.returned}
                </span>
              </div>
            )}
          </div>

          {recordsQuery.isLoading ? (
            <div className="h-48 animate-pulse rounded-2xl bg-muted" />
          ) : records.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-12 text-center dark:border-border dark:bg-card/70">
              <p className="font-sans text-sm font-medium text-slate-600 dark:text-slate-300">
                No library transactions match your filters.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm md:block dark:border-border dark:bg-card/95">
                <div className="overflow-x-auto">
                  <table className="min-w-[920px] w-full text-left text-xs">
                    <thead className="border-b border-slate-200/80 bg-slate-50/90 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-border dark:bg-muted/40">
                      <tr>
                        <th className="px-3.5 py-2.5">Loan No</th>
                        <th className="px-3.5 py-2.5">Employee</th>
                        <th className="px-3.5 py-2.5">Department</th>
                        <th className="px-3.5 py-2.5">Book</th>
                        <th className="px-3.5 py-2.5">Status</th>
                        <th className="px-3.5 py-2.5">Handover</th>
                        <th className="px-3.5 py-2.5">Due Date</th>
                        <th className="px-3.5 py-2.5">Returned</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-border/70">
                      {records.map((item) => (
                        <tr key={item.id} className="hover:bg-muted/35">
                          <td className="px-3.5 py-2.5 font-mono font-medium text-slate-600 dark:text-slate-300">
                            {item.loanNo}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {item.employeeName}
                            </p>
                            {item.employeeNo && (
                              <p className="font-mono text-[10px] text-slate-500">
                                Emp {item.employeeNo}
                              </p>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                            {item.departmentName ?? "—"}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {item.book.title}
                            </p>
                            <p className="font-mono text-[10px] text-slate-500">
                              {item.book.bookCode} · {item.book.author}
                            </p>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <LoanStatusBadge loan={item} />
                          </td>
                          <td className="px-3.5 py-2.5 tabular-nums text-slate-600 dark:text-slate-300">
                            {formatLibraryDate(item.handoverDate)}
                          </td>
                          <td className="px-3.5 py-2.5 tabular-nums text-slate-600 dark:text-slate-300">
                            {formatLibraryDate(item.dueDate)}
                          </td>
                          <td className="px-3.5 py-2.5 tabular-nums text-slate-600 dark:text-slate-300">
                            {formatLibraryDate(item.returnedDate)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile cards */}
              <div className="space-y-2.5 md:hidden">
                {records.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200/80 bg-white/95 p-3.5 shadow-sm dark:border-border dark:bg-card/95"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[11px] text-slate-500">
                          {item.loanNo} · {item.book.bookCode}
                        </p>
                        <p className="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                          {item.book.title}
                        </p>
                        <p className="mt-0.5 break-words text-xs text-slate-600 dark:text-slate-300">
                          {item.employeeName}
                          {item.employeeNo ? ` (Emp ${item.employeeNo})` : ""}
                          {item.departmentName ? ` · ${item.departmentName}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0">
                        <LoanStatusBadge loan={item} />
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span>Handover: {formatLibraryDate(item.handoverDate)}</span>
                      <span>Due: {formatLibraryDate(item.dueDate)}</span>
                      {item.returnedDate && (
                        <span>Returned: {formatLibraryDate(item.returnedDate)}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {/* Dialogs */}
      <BookFormDialog
        open={formOpen}
        book={editingBook}
        onClose={() => {
          setFormOpen(false);
          setEditingBook(null);
        }}
      />

      <HandoverDialog
        loan={handoverTarget}
        onClose={() => setHandoverTarget(null)}
      />

      <ReturnDialog
        loan={returnTarget}
        onClose={() => setReturnTarget(null)}
      />

      <RejectDialog
        loan={rejectTarget}
        onClose={() => setRejectTarget(null)}
      />
    </div>
  );
}

/* ─────────────────────────── Action Modals ─────────────────────────── */

function HandoverDialog({
  loan,
  onClose,
}: {
  loan: LibraryLoan | null;
  onClose: () => void;
}) {
  return (
    <ModalPortal>
      <AnimatePresence>
        {loan && <HandoverDialogInner key={loan.id} loan={loan} onClose={onClose} />}
      </AnimatePresence>
    </ModalPortal>
  );
}

function HandoverDialogInner({
  loan,
  onClose,
}: {
  loan: LibraryLoan;
  onClose: () => void;
}) {
  const today = colomboDateKey();
  const [handoverDate, setHandoverDate] = useState(today);
  const [durationDays, setDurationDays] = useState("14");
  const [dueDate, setDueDate] = useState(addDateKey(today, 14));
  const [notes, setNotes] = useState("");
  const handover = useHandoverLibraryLoan();

  const handleHandoverDateChange = (nextDate: string) => {
    setHandoverDate(nextDate);
    const d = Number(durationDays);
    if (nextDate && Number.isInteger(d) && d > 0) {
      setDueDate(addDateKey(nextDate, d));
    }
  };

  const handleDurationChange = (nextDuration: string) => {
    setDurationDays(nextDuration);
    const d = Number(nextDuration);
    if (handoverDate && Number.isInteger(d) && d > 0) {
      setDueDate(addDateKey(handoverDate, d));
    }
  };

  const handleDueDateChange = (nextDue: string) => {
    setDueDate(nextDue);
    if (handoverDate && nextDue) {
      const days = diffDays(handoverDate, nextDue);
      if (days > 0) setDurationDays(String(days));
    }
  };

  const submit = async () => {
    if (!handoverDate || !dueDate) {
      toast.error("Select both handover date and return due date");
      return;
    }
    const days = diffDays(handoverDate, dueDate);
    if (days < 1) {
      toast.error("Return due date must be at least 1 day after handover date");
      return;
    }
    try {
      await handover.mutateAsync({
        loanId: loan.id,
        payload: {
          handoverDate,
          dueDate,
          durationDays: days,
          notes: notes.trim() || undefined,
        },
      });
      onClose();
    } catch {
      // toast handled
    }
  };

  return (
    <motion.div
      className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.98, y: 24, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.98, y: 16, opacity: 0 }}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:max-w-md sm:rounded-2xl"
      >
        <MobileSheetHandle />
        <div className="flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
              Handover Book to Employee
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {loan.book.title} ({loan.book.bookCode})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-muted"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="rounded-xl border border-slate-200/80 bg-muted/35 p-3 text-xs dark:border-border">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {loan.employeeName}
              {loan.employeeNo ? ` (Emp ${loan.employeeNo})` : ""}
            </p>
            <p className="text-slate-500">{loan.departmentName ?? "SCOT Campus"}</p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium">Handover Date</span>
              <input
                type="date"
                value={handoverDate}
                onChange={(e) => handleHandoverDateChange(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium">Duration (Days)</span>
              <input
                type="number"
                min={1}
                max={365}
                value={durationDays}
                onChange={(e) => handleDurationChange(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium">Return Due Date</span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => handleDueDateChange(e.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring"
            />
            <p className="text-[11px] text-slate-500">
              The employee will automatically receive a Bell reminder notification one day before{" "}
              <strong>{formatLibraryDate(dueDate)}</strong>.
            </p>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium">Handover Notes (optional)</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Good condition, handed over at library counter"
              className="w-full rounded-lg border border-input bg-card p-2.5 text-xs outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
        </div>

        <div className="flex shrink-0 flex-col gap-2 border-t bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-5 sm:pb-3 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
          <button type="button" onClick={onClose} className="btn-outline px-4 text-xs font-medium">
            Cancel
          </button>
          <WriteButton
            type="button"
            pending={handover.isPending}
            onClick={() => void submit()}
            className="btn-primary px-4 text-xs font-semibold"
          >
            Confirm Handover
          </WriteButton>
        </div>
      </motion.div>
    </motion.div>
  );
}

function ReturnDialog({
  loan,
  onClose,
}: {
  loan: LibraryLoan | null;
  onClose: () => void;
}) {
  return (
    <ModalPortal>
      <AnimatePresence>
        {loan && <ReturnDialogInner key={loan.id} loan={loan} onClose={onClose} />}
      </AnimatePresence>
    </ModalPortal>
  );
}

function ReturnDialogInner({
  loan,
  onClose,
}: {
  loan: LibraryLoan;
  onClose: () => void;
}) {
  const [returnedDate, setReturnedDate] = useState(colomboDateKey());
  const [condition, setCondition] = useState<"GOOD" | "FAIR" | "DAMAGED">("GOOD");
  const [notes, setNotes] = useState("");
  const completeReturn = useReturnLibraryLoan();

  const submit = async () => {
    try {
      await completeReturn.mutateAsync({
        loanId: loan.id,
        payload: {
          returnedDate,
          returnCondition: condition,
          notes: notes.trim() || undefined,
        },
      });
      onClose();
    } catch {
      // toast handled
    }
  };

  return (
    <motion.div
      className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.98, y: 24, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.98, y: 16, opacity: 0 }}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:max-w-md sm:rounded-2xl"
      >
        <MobileSheetHandle />
        <div className="flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
              Mark Book Return Complete
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {loan.book.title} ({loan.book.bookCode})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-muted"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="rounded-xl border border-slate-200/80 bg-muted/35 p-3 text-xs dark:border-border">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {loan.employeeName}
              {loan.employeeNo ? ` (Emp ${loan.employeeNo})` : ""}
            </p>
            <p className="text-slate-500">
              Handed over {formatLibraryDate(loan.handoverDate)} · Due{" "}
              {formatLibraryDate(loan.dueDate)}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium">Return Date</span>
              <input
                type="date"
                value={returnedDate}
                onChange={(e) => setReturnedDate(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium">Book Condition</span>
              <select
                value={condition}
                onChange={(e) =>
                  setCondition(e.target.value as "GOOD" | "FAIR" | "DAMAGED")
                }
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="GOOD">Good</option>
                <option value="FAIR">Fair</option>
                <option value="DAMAGED">Damaged</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium">Return Notes (optional)</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note on book return…"
              className="w-full rounded-lg border border-input bg-card p-2.5 text-xs outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
        </div>

        <div className="flex shrink-0 flex-col gap-2 border-t bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-5 sm:pb-3 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
          <button type="button" onClick={onClose} className="btn-outline px-4 text-xs font-medium">
            Cancel
          </button>
          <WriteButton
            type="button"
            pending={completeReturn.isPending}
            onClick={() => void submit()}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <CheckCircle2 className="size-3.5" />
            Return Complete
          </WriteButton>
        </div>
      </motion.div>
    </motion.div>
  );
}

function RejectDialog({
  loan,
  onClose,
}: {
  loan: LibraryLoan | null;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const reject = useRejectLibraryLoan();

  const handleClose = () => {
    setReason("");
    onClose();
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {loan && (
          <motion.div
            className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              initial={{ scale: 0.98, y: 24, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.98, y: 16, opacity: 0 }}
              className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:max-w-md sm:rounded-2xl"
            >
              <MobileSheetHandle />
              <div className="flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3.5 sm:px-5 sm:py-4">
                <div className="min-w-0 flex-1">
                  <h2 className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                    Decline Book Request
                  </h2>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {loan.book.title} · {loan.employeeName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-muted"
                  aria-label="Close"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="p-4 sm:p-5">
                <label className="block space-y-1">
                  <span className="text-xs font-medium">Reason (optional)</span>
                  <textarea
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Copy reserved for reference section"
                    className="w-full rounded-lg border border-input bg-card p-2.5 text-xs outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
              </div>
              <div className="flex shrink-0 flex-col gap-2 border-t bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-5 sm:pb-3 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
                <button
                  type="button"
                  onClick={handleClose}
                  className="btn-outline px-4 text-xs font-medium"
                >
                  Cancel
                </button>
                <WriteButton
                  type="button"
                  pending={reject.isPending}
                  onClick={async () => {
                    try {
                      await reject.mutateAsync({
                        loanId: loan.id,
                        reason: reason.trim() || undefined,
                      });
                      handleClose();
                    } catch {
                      // toast handled
                    }
                  }}
                  className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  Decline Request
                </WriteButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}

/* ─────────────────────────── Shared Badges / Cards ─────────────────────────── */

function LoanStatusBadge({ loan }: { loan: LibraryLoan }) {
  const styles: Record<string, { label: string; cls: string }> = {
    REQUESTED: {
      label: "Requested",
      cls: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
    },
    ISSUED: {
      label: "Borrowed",
      cls: "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
    },
    OVERDUE: {
      label: "Overdue",
      cls: "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300",
    },
    RETURNED: {
      label: "Returned",
      cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    },
    REJECTED: {
      label: "Declined",
      cls: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    },
    CANCELLED: {
      label: "Cancelled",
      cls: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    },
  };
  const s = styles[loan.effectiveStatus] ?? styles.REQUESTED!;
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold", s.cls)}>
      {s.label}
    </span>
  );
}

function ManageKpi({
  icon: Icon,
  label,
  value,
  sub,
  tone,
  highlight,
}: {
  icon: typeof BookOpen;
  label: string;
  value: number;
  sub: string;
  tone: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-2xl border bg-white/90 p-3.5 shadow-sm dark:bg-card/90",
        highlight
          ? "border-amber-300 dark:border-amber-700"
          : "border-slate-200/80 dark:border-border",
      )}
    >
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tone)}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-sans text-[11px] font-medium text-slate-500 uppercase">
          {label}
        </p>
        <p className="font-sans text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
          {value}
        </p>
        <p className="truncate font-sans text-[11px] text-slate-400">{sub}</p>
      </div>
    </div>
  );
}
