"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Globe,
  Hash,
  Layers,
  MapPin,
  Send,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { BookClassificationTags } from "@/components/erp/library/BookClassificationTags";
import { BookCover } from "@/components/erp/library/BookCover";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { WriteButton } from "@/components/erp/WriteButton";
import { useRequestLibraryBook } from "@/hooks/use-library";
import type { LibraryBook } from "@/lib/library";
import { modalSheetFooterClass } from "@/lib/modal-sheet";
import { cn } from "@/lib/utils";

export function BookDetailDialog({
  book,
  onClose,
  onFilterByClassification,
}: {
  book: LibraryBook | null;
  onClose: () => void;
  onFilterByClassification?: (filter: {
    category: string;
    bookClass?: string;
    subClass?: string;
  }) => void;
}) {
  return (
    <ModalPortal>
      <AnimatePresence>
        {book && (
          <BookDetailInner
            key={book.id}
            book={book}
            onClose={onClose}
            onFilterByClassification={onFilterByClassification}
          />
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}

function BookDetailInner({
  book,
  onClose,
  onFilterByClassification,
}: {
  book: LibraryBook;
  onClose: () => void;
  onFilterByClassification?: (filter: {
    category: string;
    bookClass?: string;
    subClass?: string;
  }) => void;
}) {
  const [notes, setNotes] = useState("");
  const requestBook = useRequestLibraryBook();

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const handleRequest = async () => {
    try {
      await requestBook.mutateAsync({
        bookId: book.id,
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch {
      // toast handled by hook
    }
  };

  const canRequest =
    book.isActive && book.availableQty > 0 && !book.myActiveLoanStatus;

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
        aria-labelledby="book-detail-title"
        onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.98, y: 28, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.98, y: 16, opacity: 0 }}
        transition={{ type: "spring", stiffness: 360, damping: 30 }}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl"
      >
        <MobileSheetHandle />
        <div className="flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-steel dark:text-primary">
                {book.bookCode}
              </span>
            </div>
            <h2
              id="book-detail-title"
              className="mt-1 break-words font-sans text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-slate-100"
            >
              {book.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-muted"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="custom-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
            <BookCover
              title={book.title}
              author={book.author}
              category={book.category}
              coverImageUrl={book.coverImageUrl}
              size="detail"
            />
            <div className="w-full min-w-0 flex-1 space-y-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Author
                </p>
                <p className="break-words font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {book.author}
                </p>
              </div>

              {/* Availability Banner */}
              <div
                className={cn(
                  "flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5",
                  book.availableQty > 0
                    ? "border-emerald-200 bg-emerald-50/80 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : "border-rose-200 bg-rose-50/80 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200",
                )}
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <BookOpen className="size-3.5 shrink-0" />
                  {book.availableQty > 0
                    ? "Available to Borrow"
                    : "Currently Out of Stock"}
                </span>
                <span className="font-mono text-xs font-bold tabular-nums">
                  {book.availableQty} / {book.totalQty} copies
                </span>
              </div>

              {/* Key Book Metadata Grid */}
              <div className="grid grid-cols-1 gap-2.5 text-xs min-[380px]:grid-cols-2">
                {book.isbn && (
                  <MetaItem icon={Hash} label="ISBN" value={book.isbn} mono />
                )}
                {book.shelfLocation && (
                  <MetaItem
                    icon={MapPin}
                    label="Shelf / Rack"
                    value={book.shelfLocation}
                  />
                )}
                {book.publisher && (
                  <MetaItem
                    icon={Building2}
                    label="Publisher"
                    value={book.publisher}
                  />
                )}
                {book.publicationYear && (
                  <MetaItem
                    icon={Calendar}
                    label="Year"
                    value={String(book.publicationYear)}
                  />
                )}
                {book.edition && (
                  <MetaItem icon={Layers} label="Edition" value={book.edition} />
                )}
                <MetaItem
                  icon={Globe}
                  label="Language"
                  value={book.language || "English"}
                />
              </div>
            </div>
          </div>

          {/* Classification Hierarchy Card */}
          <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-border dark:bg-muted/30">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Classification Hierarchy
              </p>
              {onFilterByClassification && (
                <span className="text-[10px] text-slate-400">
                  Click any level to filter
                </span>
              )}
            </div>
            <BookClassificationTags
              category={book.category}
              bookClass={book.bookClass}
              subClass={book.subClass}
              variant="hierarchy"
              onSelectCategory={
                onFilterByClassification
                  ? (cat) => {
                      onFilterByClassification({ category: cat });
                      onClose();
                    }
                  : undefined
              }
              onSelectClass={
                onFilterByClassification
                  ? (cat, cls) => {
                      onFilterByClassification({ category: cat, bookClass: cls });
                      onClose();
                    }
                  : undefined
              }
              onSelectSubClass={
                onFilterByClassification
                  ? (cat, cls, sub) => {
                      onFilterByClassification({
                        category: cat,
                        bookClass: cls ?? undefined,
                        subClass: sub,
                      });
                      onClose();
                    }
                  : undefined
              }
            />
          </div>

          {book.description && (
            <div className="rounded-xl border border-slate-200/80 bg-muted/30 p-3.5 dark:border-border">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                About this book
              </p>
              <p className="mt-1.5 whitespace-pre-line break-words font-sans text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {book.description}
              </p>
            </div>
          )}

          {book.myActiveLoanStatus === "ISSUED" ? (
            <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 py-3 text-xs font-medium text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <span>
                You currently have this book borrowed. Check the My Books tab for
                your return due date.
              </span>
            </div>
          ) : book.myActiveLoanStatus === "REQUESTED" ? (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-3 text-xs font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <Clock className="mt-0.5 size-4 shrink-0" />
              <span>
                Your borrow request is pending with the Librarian. You will be
                notified when it is ready for handover.
              </span>
            </div>
          ) : book.availableQty > 0 ? (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Optional Note for Librarian
              </span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Needed for module prep — can collect today afternoon"
                className="w-full rounded-lg border border-input bg-card p-2.5 text-base outline-none focus:ring-2 focus:ring-ring sm:text-sm"
              />
            </label>
          ) : null}
        </div>

        <div className={cn(modalSheetFooterClass, "bg-muted/40")}>
          <button
            type="button"
            onClick={onClose}
            className="btn-outline px-4 text-sm font-medium"
          >
            Close
          </button>
          {canRequest && (
            <WriteButton
              type="button"
              pending={requestBook.isPending}
              onClick={() => void handleRequest()}
              className="btn-primary inline-flex w-full items-center justify-center gap-1.5 px-5 text-sm font-semibold sm:w-auto"
            >
              <Send className="size-3.5" />
              Request to Borrow
            </WriteButton>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

function MetaItem({
  icon: Icon,
  label,
  value,
  mono,
}: {
  icon: typeof Hash;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-slate-200/70 bg-white/70 px-2.5 py-2 dark:border-border dark:bg-card/60">
      <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
        <Icon className="size-3 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <p
        title={value}
        className={cn(
          "mt-0.5 break-words [overflow-wrap:anywhere] text-xs font-semibold text-slate-800 dark:text-slate-100",
          mono && "font-mono",
        )}
      >
        {value}
      </p>
    </div>
  );
}
