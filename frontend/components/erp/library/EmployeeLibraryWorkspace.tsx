"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { BookClassificationTags } from "@/components/erp/library/BookClassificationTags";
import { BookCover } from "@/components/erp/library/BookCover";
import { BookDetailDialog } from "@/components/erp/library/BookDetailDialog";
import { LibraryHierarchyFilter } from "@/components/erp/library/LibraryHierarchyFilter";
import { TabNotificationBell } from "@/components/erp/notifications/TabNotificationBell";
import { WriteButton } from "@/components/erp/WriteButton";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  useCancelLibraryRequest,
  useLibraryBooks,
  useMyLibraryBooks,
} from "@/hooks/use-library";
import { useAutoReadNotifications } from "@/hooks/use-notifications";
import { useSubTabNotificationCounts } from "@/hooks/use-tab-notification-bells";
import { isLibrarianUser } from "@/lib/dashboard-view";
import { formatLibraryDate, type LibraryLoan } from "@/lib/library";
import type { NotificationType } from "@/lib/notifications";
import { cn } from "@/lib/utils";

type EmployeeTab = "browse" | "my-books";

const EMPLOYEE_LIBRARY_NOTICE_TYPES: NotificationType[] = [
  "LIBRARY_BOOK_ISSUED",
  "LIBRARY_BOOK_DUE_REMINDER",
  "LIBRARY_BOOK_OVERDUE",
  "LIBRARY_BOOK_RETURNED",
  "LIBRARY_REQUEST_REJECTED",
];

export function EmployeeLibraryWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab: EmployeeTab =
    searchParams.get("tab") === "my-books" ? "my-books" : "browse";

  const setTab = (next: EmployeeTab) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "browse") params.delete("tab");
    else params.set("tab", next);
    const qs = params.toString();
    router.replace(qs ? `/library?${qs}` : "/library", { scroll: false });
  };

  const actor = useDashboardActor();
  const { view } = useDashboardView();
  const isLibrarian = isLibrarianUser(actor.user);
  const subTabCounts = useSubTabNotificationCounts(actor.user?.id ?? null, view);
  const myBooksAutoReadTarget = useMemo(
    () =>
      tab === "my-books" ? { types: EMPLOYEE_LIBRARY_NOTICE_TYPES } : null,
    [tab],
  );
  useAutoReadNotifications(actor.user?.id ?? null, myBooksAutoReadTarget);

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [category, setCategory] = useState("ALL");
  const [bookClass, setBookClass] = useState("ALL");
  const [subClass, setSubClass] = useState("ALL");
  const [page, setPage] = useState(1);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);

  const handleSearchChange = (next: string) => {
    setSearch(next);
    setPage(1);
  };

  const handleCategoryChange = (next: string) => {
    setCategory(next);
    setBookClass("ALL");
    setSubClass("ALL");
    setPage(1);
  };

  const handleBookClassChange = (next: string) => {
    setBookClass(next);
    setSubClass("ALL");
    setPage(1);
  };

  const handleSubClassChange = (next: string) => {
    setSubClass(next);
    setPage(1);
  };

  const resetHierarchyFilters = () => {
    setCategory("ALL");
    setBookClass("ALL");
    setSubClass("ALL");
    setPage(1);
  };

  const booksQuery = useLibraryBooks(
    { search: debouncedSearch, category, bookClass, subClass },
    Boolean(actor.user?.id),
  );
  const myBooksQuery = useMyLibraryBooks(Boolean(actor.user?.id));
  const cancelRequest = useCancelLibraryRequest();

  const books = useMemo(
    () => booksQuery.data?.books ?? [],
    [booksQuery.data?.books],
  );
  const PAGE_SIZE = 24;
  const totalPages = Math.max(1, Math.ceil(books.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedBooks = useMemo(
    () => books.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [books, safePage],
  );
  const categories = booksQuery.data?.categories ?? [];
  const classificationFacets = booksQuery.data?.classificationFacets ?? [];
  const selectedBook = useMemo(
    () => (selectedBookId ? books.find((b) => b.id === selectedBookId) ?? null : null),
    [books, selectedBookId],
  );

  const myLoans = useMemo(
    () => myBooksQuery.data?.items ?? [],
    [myBooksQuery.data?.items],
  );

  const activeBorrowed = useMemo(
    () => myLoans.filter((l) => l.status === "ISSUED"),
    [myLoans],
  );
  const pendingRequests = useMemo(
    () => myLoans.filter((l) => l.status === "REQUESTED"),
    [myLoans],
  );
  const completedHistory = useMemo(
    () =>
      myLoans.filter(
        (l) =>
          l.status === "RETURNED" ||
          l.status === "REJECTED" ||
          l.status === "CANCELLED",
      ),
    [myLoans],
  );
  const dueSoonCount = myBooksQuery.data?.summary.dueSoon ?? 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader eyebrow="Campus Library" title="Library">
        {isLibrarian && (
          <Link
            href="/library/manage"
            className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
          >
            <BookOpenCheck className="size-3.5" />
            Manage Library
          </Link>
        )}
      </PageHeader>

      {/* Summary KPIs — responsive stacking on 360px mobile */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <KpiCard
          icon={BookOpen}
          label="Library Books"
          value={booksQuery.data?.summary.totalTitles ?? 0}
          hint={`${booksQuery.data?.summary.availableCopies ?? 0} copies available`}
          tone="bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
        />
        <KpiCard
          icon={BookMarked}
          label="My Borrowed"
          value={activeBorrowed.length}
          hint={
            activeBorrowed.length === 1
              ? "1 book in hand"
              : `${activeBorrowed.length} books in hand`
          }
          tone="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
        />
        <KpiCard
          icon={Clock}
          label="Pending Requests"
          value={pendingRequests.length}
          hint="Awaiting handover"
          tone="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"
        />
        <KpiCard
          icon={Bell}
          label="Reminders"
          value={dueSoonCount}
          hint={dueSoonCount > 0 ? "Due tomorrow / overdue" : "All on schedule"}
          tone={
            dueSoonCount > 0
              ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
              : "bg-slate-100 text-slate-600 dark:bg-muted dark:text-slate-300"
          }
          highlight={dueSoonCount > 0}
        />
      </div>

      {/* Main Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/80 pb-3 dark:border-border">
        <button
          type="button"
          onClick={() => setTab("browse")}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-all",
            tab === "browse"
              ? "bg-navy text-white shadow-sm dark:bg-gold dark:text-navy"
              : "bg-card text-slate-600 ring-1 ring-slate-200 hover:bg-muted dark:text-slate-300 dark:ring-border",
          )}
        >
          <BookOpen className="size-3.5" />
          Browse Books
          <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] tabular-nums">
            {booksQuery.data?.summary.totalTitles ?? books.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab("my-books")}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-all",
            tab === "my-books"
              ? "bg-navy text-white shadow-sm dark:bg-gold dark:text-navy"
              : "bg-card text-slate-600 ring-1 ring-slate-200 hover:bg-muted dark:text-slate-300 dark:ring-border",
          )}
        >
          <BookMarked className="size-3.5" />
          My Books
          <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] tabular-nums">
            {activeBorrowed.length + pendingRequests.length}
          </span>
          {dueSoonCount > 0 && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
              <Bell className="size-2.5" />
              {dueSoonCount} Due
            </span>
          )}
          {(subTabCounts["library:my-books"] ?? 0) > 0 && (
            <TabNotificationBell
              variant="inline"
              count={subTabCounts["library:my-books"] ?? 0}
            />
          )}
        </button>
      </div>

      {tab === "browse" ? (
        <section className="space-y-4">
          {/* Unified Search & Dewey Dropdown Filter Bar */}
          <LibraryHierarchyFilter
            search={search}
            onSearchChange={handleSearchChange}
            searchPlaceholder="Search Book Code (Acc No), title, author, ISBN…"
            isSearching={booksQuery.isFetching && !booksQuery.isLoading}
            category={category}
            bookClass={bookClass}
            subClass={subClass}
            facets={classificationFacets}
            fallbackCategories={categories}
            filteredCount={books.length}
            onCategoryChange={handleCategoryChange}
            onBookClassChange={handleBookClassChange}
            onSubClassChange={handleSubClassChange}
            onReset={resetHierarchyFilters}
          />

          {booksQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-80 animate-pulse rounded-2xl bg-muted" />
              ))}
            </div>
          ) : booksQuery.isError ? (
            <ErrorBanner
              message="Could not load the library catalog right now."
              onRetry={() => void booksQuery.refetch()}
            />
          ) : books.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
              <BookOpen className="mx-auto size-10 text-slate-400" />
              <p className="mt-3 font-sans text-sm font-semibold text-slate-800 dark:text-slate-100">
                No books found
              </p>
              <p className="mt-1 font-sans text-xs text-slate-500">
                {search || category !== "ALL" || bookClass !== "ALL" || subClass !== "ALL"
                  ? "Try clearing your search or hierarchy filters."
                  : "Books added by the Librarian will appear here."}
              </p>
              {(search ||
                category !== "ALL" ||
                bookClass !== "ALL" ||
                subClass !== "ALL") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    resetHierarchyFilters();
                  }}
                  className="btn-outline mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
                >
                  <RotateCcw className="size-3.5" />
                  Clear all filters
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {paginatedBooks.map((book) => (
                <article
                  key={book.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedBookId(book.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedBookId(book.id);
                    }
                  }}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 p-3.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-steel/40 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-ring dark:border-border dark:bg-card/90"
                >
                  <div className="relative">
                    <BookCover
                      title={book.title}
                      author={book.author}
                      category={book.category}
                      coverImageUrl={book.coverImageUrl}
                      size="card"
                    />
                    {/* Positioned bottom-right so it never overlaps top category / book icon */}
                    <span
                      className={cn(
                        "absolute right-2.5 bottom-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold shadow-sm backdrop-blur-sm",
                        book.availableQty > 0
                          ? "bg-emerald-600/95 text-white"
                          : "bg-rose-600/95 text-white",
                      )}
                    >
                      {book.availableQty > 0
                        ? `${book.availableQty} Available`
                        : "Out of Stock"}
                    </span>
                  </div>

                  <div className="mt-3 flex min-w-0 flex-1 flex-col">
                    {/* Top Meta Row: Book Code (Acc No) + Short Category Pill */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] font-bold tracking-tight text-slate-700 dark:bg-muted dark:text-slate-200">
                        {book.bookCode}
                      </span>
                      <BookClassificationTags
                        category={book.category}
                        variant="card-category"
                        onSelectCategory={(cat) => handleCategoryChange(cat)}
                      />
                    </div>

                    <h3 className="mt-2 line-clamp-2 break-words font-sans text-sm font-bold leading-snug text-slate-900 group-hover:text-steel dark:text-slate-100 dark:group-hover:text-primary">
                      {book.title}
                    </h3>
                    <p className="mt-0.5 truncate font-sans text-xs text-slate-500">
                      by {book.author}
                    </p>

                    {/* Compact 1-Line Short Hierarchy Trail (Class › Subclass) */}
                    {(book.bookClass || book.subClass) && (
                      <BookClassificationTags
                        category={book.category}
                        bookClass={book.bookClass}
                        subClass={book.subClass}
                        variant="card-trail"
                        onSelectClass={(cat, cls) => {
                          setCategory(cat);
                          setBookClass(cls);
                          setSubClass("ALL");
                          setPage(1);
                        }}
                        onSelectSubClass={(cat, cls, sub) => {
                          setCategory(cat);
                          setBookClass(cls ?? "ALL");
                          setSubClass(sub);
                          setPage(1);
                        }}
                        className="mt-2"
                      />
                    )}

                    {book.description && (
                      <p className="mt-2 line-clamp-2 break-words font-sans text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                        {book.description}
                      </p>
                    )}

                    <div className="mt-auto pt-3">
                      <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-border/60">
                        <span className="inline-flex min-w-0 items-center gap-1 truncate text-[11px] text-slate-500">
                          {book.shelfLocation ? (
                            <>
                              <MapPin className="size-3 shrink-0" />
                              <span className="truncate">{book.shelfLocation}</span>
                            </>
                          ) : (
                            <span>
                              {book.availableQty}/{book.totalQty} copies
                            </span>
                          )}
                        </span>
                        {book.myActiveLoanStatus === "ISSUED" ? (
                          <span className="shrink-0 rounded-full bg-blue-100 px-2.5 py-1 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                            Borrowed
                          </span>
                        ) : book.myActiveLoanStatus === "REQUESTED" ? (
                          <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            Requested
                          </span>
                        ) : (
                          <span className="shrink-0 font-sans text-xs font-semibold text-steel group-hover:underline dark:text-primary">
                            View &amp; Request →
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              ))}
              </div>

              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/90 px-4 py-2.5 text-xs shadow-xs dark:border-border dark:bg-card/90">
                  <span className="text-slate-500 tabular-nums dark:text-slate-400">
                    Showing {(safePage - 1) * PAGE_SIZE + 1}–
                    {Math.min(safePage * PAGE_SIZE, books.length)} of{" "}
                    <strong className="text-slate-800 dark:text-slate-100">
                      {books.length}
                    </strong>{" "}
                    books
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => {
                        setPage((p) => Math.max(1, p - 1));
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <ChevronLeft className="size-3.5" />
                      Prev
                    </button>
                    <span className="px-2 font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => {
                        setPage((p) => Math.min(totalPages, p + 1));
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Next
                      <ChevronRight className="size-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-6">
          {myBooksQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />
              ))}
            </div>
          ) : myBooksQuery.isError ? (
            <ErrorBanner
              message="Could not load your borrowed books right now."
              onRetry={() => void myBooksQuery.refetch()}
            />
          ) : myLoans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
              <BookMarked className="mx-auto size-10 text-slate-400" />
              <p className="mt-3 font-sans text-sm font-semibold text-slate-800 dark:text-slate-100">
                No books borrowed or requested yet
              </p>
              <p className="mt-1 font-sans text-xs text-slate-500">
                Browse the Library catalog and send a borrow request for any available book.
              </p>
              <button
                type="button"
                onClick={() => setTab("browse")}
                className="btn-primary mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold"
              >
                <BookOpen className="size-3.5" />
                Browse Catalog
              </button>
            </div>
          ) : (
            <>
              {/* Active Handed-Over Books */}
              {activeBorrowed.length > 0 && (
                <div className="space-y-3">
                  <h2 className="font-sans text-xs font-bold tracking-wider text-slate-500 uppercase">
                    Currently Borrowed ({activeBorrowed.length})
                  </h2>
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {activeBorrowed.map((loan) => (
                      <MyActiveLoanCard key={loan.id} loan={loan} />
                    ))}
                  </div>
                </div>
              )}

              {/* Pending Requests */}
              {pendingRequests.length > 0 && (
                <div className="space-y-3">
                  <h2 className="font-sans text-xs font-bold tracking-wider text-slate-500 uppercase">
                    Pending Requests ({pendingRequests.length})
                  </h2>
                  <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                    {pendingRequests.map((loan) => (
                      <div
                        key={loan.id}
                        className="flex flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-indigo-200/80 bg-white/95 p-3.5 shadow-sm sm:p-4 dark:border-indigo-900/60 dark:bg-card/95"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <BookCover
                            title={loan.book.title}
                            category={loan.book.category}
                            coverImageUrl={loan.book.coverImageUrl}
                            size="thumb"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] font-bold tracking-tight text-slate-700 dark:bg-muted dark:text-slate-200">
                                  {loan.book.bookCode}
                                </span>
                                <span className="truncate font-mono text-[11px] text-slate-400">
                                  {loan.loanNo}
                                </span>
                              </div>
                              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                <Clock className="size-2.5 shrink-0" />
                                Awaiting Handover
                              </span>
                            </div>
                            <h3 className="mt-1.5 line-clamp-2 break-words font-sans text-sm font-bold leading-snug text-slate-900 dark:text-slate-100">
                              {loan.book.title}
                            </h3>
                            <p className="mt-0.5 truncate font-sans text-xs text-slate-500">
                              by {loan.book.author}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-border/60">
                          <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <CalendarDays className="size-3.5 shrink-0 text-slate-400" />
                            <span className="truncate">
                              Requested{" "}
                              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                                {formatLibraryDate(loan.requestedAt)}
                              </strong>
                            </span>
                          </span>
                          <WriteButton
                            type="button"
                            pending={
                              cancelRequest.isPending &&
                              cancelRequest.variables === loan.id
                            }
                            onClick={() => cancelRequest.mutate(loan.id)}
                            className="btn-outline inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-medium text-rose-600 hover:border-rose-300 hover:bg-rose-50 dark:text-rose-400 dark:hover:border-rose-800 dark:hover:bg-rose-950/40"
                          >
                            <XCircle className="size-3.5 shrink-0" />
                            Cancel Request
                          </WriteButton>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Completed / Returned History (intentionally styled dull / muted) */}
              {completedHistory.length > 0 && (
                <div className="space-y-3">
                  <h2 className="font-sans text-xs font-bold tracking-wider text-slate-400 uppercase">
                    Completed &amp; Past Records ({completedHistory.length})
                  </h2>
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {completedHistory.map((loan) => (
                      <div
                        key={loan.id}
                        className="flex items-start gap-3 overflow-hidden rounded-2xl border border-slate-200/70 bg-slate-100/75 p-3.5 opacity-75 transition-opacity hover:opacity-95 dark:border-border/60 dark:bg-muted/35"
                      >
                        <BookCover
                          title={loan.book.title}
                          category={loan.book.category}
                          coverImageUrl={loan.book.coverImageUrl}
                          size="thumb"
                          dull
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="shrink-0 rounded-md bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10.5px] font-bold tracking-tight text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {loan.book.bookCode}
                              </span>
                              <span className="truncate font-mono text-[11px] text-slate-400">
                                {loan.loanNo}
                              </span>
                            </div>
                            <span
                              className={cn(
                                "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                loan.status === "RETURNED"
                                  ? "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                  : "bg-slate-200/80 text-slate-500 dark:bg-slate-800/80 dark:text-slate-400",
                              )}
                            >
                              <CheckCircle2 className="size-3 shrink-0" />
                              {loan.status === "RETURNED"
                                ? "Returned · Complete"
                                : loan.status === "REJECTED"
                                  ? "Declined"
                                  : "Cancelled"}
                            </span>
                          </div>
                          <p className="mt-1.5 line-clamp-2 break-words font-sans text-sm font-semibold leading-snug text-slate-600 dark:text-slate-300">
                            {loan.book.title}
                          </p>
                          <p className="mt-1 line-clamp-2 break-words font-sans text-xs text-slate-500">
                            {loan.status === "RETURNED"
                              ? `Borrowed ${formatLibraryDate(loan.handoverDate)} → Returned ${formatLibraryDate(loan.returnedDate)}`
                              : loan.rejectionReason
                                ? `Note: ${loan.rejectionReason}`
                                : `Updated ${formatLibraryDate(loan.rejectedAt ?? loan.requestedAt)}`}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      <BookDetailDialog
        book={selectedBook}
        onClose={() => setSelectedBookId(null)}
        onFilterByClassification={({ category: cat, bookClass: cls, subClass: sub }) => {
          setTab("browse");
          setCategory(cat);
          setBookClass(cls ?? "ALL");
          setSubClass(sub ?? "ALL");
          setPage(1);
        }}
      />
    </div>
  );
}

function MyActiveLoanCard({ loan }: { loan: LibraryLoan }) {
  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-3 overflow-hidden rounded-2xl border bg-white/95 p-3.5 shadow-sm sm:p-4 dark:bg-card/95",
        loan.isOverdue
          ? "border-rose-300 ring-1 ring-rose-200 dark:border-rose-800 dark:ring-rose-900/50"
          : loan.isDueTomorrow || loan.isDueToday
            ? "border-amber-300 ring-1 ring-amber-200 dark:border-amber-700 dark:ring-amber-900/50"
            : "border-slate-200/80 dark:border-border",
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <BookCover
          title={loan.book.title}
          category={loan.book.category}
          coverImageUrl={loan.book.coverImageUrl}
          size="thumb"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] font-bold tracking-tight text-slate-700 dark:bg-muted dark:text-slate-200">
                {loan.book.bookCode}
              </span>
              <span className="truncate font-mono text-[11px] text-slate-400">
                {loan.loanNo}
              </span>
            </div>
            {loan.isOverdue ? (
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                <AlertTriangle className="size-3 shrink-0" />
                Overdue by {Math.abs(loan.daysRemaining ?? 0)}d
              </span>
            ) : loan.isDueToday ? (
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-200">
                <Bell className="size-3 shrink-0" />
                Due Today
              </span>
            ) : loan.isDueTomorrow ? (
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200">
                <Bell className="size-3 shrink-0" />
                Reminder: Due Tomorrow
              </span>
            ) : (
              <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                In Hand · {loan.daysRemaining}d left
              </span>
            )}
          </div>

          <h3 className="mt-1.5 line-clamp-2 break-words font-sans text-sm font-bold leading-snug text-slate-900 dark:text-slate-100">
            {loan.book.title}
          </h3>
          <p className="mt-0.5 truncate font-sans text-xs text-slate-500">
            by {loan.book.author}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600 dark:border-border/60 dark:text-slate-300">
        <span className="inline-flex items-center gap-1">
          <CalendarDays className="size-3.5 shrink-0 text-slate-400" />
          Handover: <strong>{formatLibraryDate(loan.handoverDate)}</strong>
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="size-3.5 shrink-0 text-slate-400" />
          Return by:{" "}
          <strong
            className={cn(
              loan.isOverdue && "text-rose-600 dark:text-rose-400",
              (loan.isDueTomorrow || loan.isDueToday) &&
                "text-amber-700 dark:text-amber-300",
            )}
          >
            {formatLibraryDate(loan.dueDate)}
          </strong>
        </span>
      </div>
    </div>
  );
}

function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 px-5 py-8 text-center dark:border-rose-900 dark:bg-rose-950/35">
      <p className="font-sans text-sm font-medium text-rose-700 dark:text-rose-300">
        {message}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="btn-outline inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
      >
        <RotateCcw className="size-3.5" />
        Retry
      </button>
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  hint,
  tone,
  highlight,
}: {
  icon: typeof BookOpen;
  label: string;
  value: number;
  hint: string;
  tone: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-2 rounded-2xl border bg-white/90 p-3 shadow-sm sm:flex-row sm:items-center sm:gap-3 sm:p-3.5 dark:bg-card/90",
        highlight
          ? "border-amber-300 dark:border-amber-700"
          : "border-slate-200/80 dark:border-border",
      )}
    >
      <span
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-xl sm:size-10",
          tone,
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="w-full min-w-0 flex-1">
        <p className="truncate font-sans text-[10px] font-semibold text-slate-500 uppercase sm:text-[11px]">
          {label}
        </p>
        <p className="font-sans text-lg font-bold tabular-nums text-slate-900 sm:text-xl dark:text-slate-100">
          {value}
        </p>
        <p className="truncate font-sans text-[11px] text-slate-400">{hint}</p>
      </div>
    </div>
  );
}
