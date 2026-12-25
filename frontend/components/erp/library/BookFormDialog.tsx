"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ImagePlus, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { BookCover } from "@/components/erp/library/BookCover";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  useCreateLibraryBook,
  useUpdateLibraryBook,
} from "@/hooks/use-library";
import {
  LIBRARY_CATEGORIES,
  type LibraryBook,
} from "@/lib/library";

const inputClass =
  "h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

export function BookFormDialog({
  open,
  book,
  onClose,
}: {
  open: boolean;
  book: LibraryBook | null;
  onClose: () => void;
}) {
  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <BookFormInner
            key={book?.id ?? "new-book"}
            book={book}
            onClose={onClose}
          />
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}

function BookFormInner({
  book,
  onClose,
}: {
  book: LibraryBook | null;
  onClose: () => void;
}) {
  const isEdit = Boolean(book);
  const createBook = useCreateLibraryBook();
  const updateBook = useUpdateLibraryBook();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [bookCode, setBookCode] = useState(book?.bookCode ?? "");
  const [title, setTitle] = useState(book?.title ?? "");
  const [author, setAuthor] = useState(book?.author ?? "");
  const [isbn, setIsbn] = useState(book?.isbn ?? "");
  const [category, setCategory] = useState(book?.category ?? "General");
  const [publisher, setPublisher] = useState(book?.publisher ?? "");
  const [publicationYear, setPublicationYear] = useState(
    book?.publicationYear ? String(book.publicationYear) : "",
  );
  const [edition, setEdition] = useState(book?.edition ?? "");
  const [language, setLanguage] = useState(book?.language ?? "English");
  const [shelfLocation, setShelfLocation] = useState(book?.shelfLocation ?? "");
  const [totalQty, setTotalQty] = useState(String(book?.totalQty ?? 1));
  const [description, setDescription] = useState(book?.description ?? "");
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(
    book?.coverImageUrl ?? null,
  );
  const [coverFileName, setCoverFileName] = useState<string>("");

  const issuedQty = book ? Math.max(0, book.totalQty - book.availableQty) : 0;
  const parsedTotal = Number(totalQty);
  const previewAvailable =
    Number.isInteger(parsedTotal) && parsedTotal >= issuedQty
      ? parsedTotal - issuedQty
      : null;

  const pending = createBook.isPending || updateBook.isPending;

  const handleImagePick = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file (JPG, PNG, or WebP)");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Cover image must be 2 MB or smaller");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCoverImageUrl(reader.result);
        setCoverFileName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      toast.error("Book title is required");
      return;
    }
    if (!author.trim()) {
      toast.error("Author name is required");
      return;
    }
    const qty = Number(totalQty);
    if (!Number.isInteger(qty) || qty < (isEdit ? issuedQty : 1)) {
      toast.error(
        isEdit
          ? `Total quantity must be at least ${issuedQty} (currently borrowed)`
          : "Total quantity must be at least 1",
      );
      return;
    }
    const yearNum = publicationYear.trim() ? Number(publicationYear.trim()) : undefined;
    if (
      yearNum !== undefined &&
      (!Number.isInteger(yearNum) || yearNum < 1450 || yearNum > 2100)
    ) {
      toast.error("Enter a valid publication year");
      return;
    }

    try {
      if (book) {
        await updateBook.mutateAsync({
          id: book.id,
          payload: {
            bookCode: bookCode.trim() || undefined,
            title: title.trim(),
            author: author.trim(),
            isbn: isbn.trim(),
            category: category.trim() || "General",
            publisher: publisher.trim(),
            publicationYear: yearNum ?? null,
            edition: edition.trim(),
            language: language.trim() || "English",
            shelfLocation: shelfLocation.trim(),
            description: description.trim(),
            coverImageUrl,
            coverFileName: coverFileName || undefined,
            totalQty: qty,
          },
        });
      } else {
        await createBook.mutateAsync({
          bookCode: bookCode.trim() || undefined,
          title: title.trim(),
          author: author.trim(),
          isbn: isbn.trim() || undefined,
          category: category.trim() || "General",
          publisher: publisher.trim() || undefined,
          publicationYear: yearNum,
          edition: edition.trim() || undefined,
          language: language.trim() || "English",
          shelfLocation: shelfLocation.trim() || undefined,
          description: description.trim() || undefined,
          coverImageUrl: coverImageUrl || undefined,
          coverFileName: coverFileName || undefined,
          totalQty: qty,
        });
      }
      onClose();
    } catch {
      // handled by mutation toast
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
        aria-labelledby="book-form-title"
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
            <h2
              id="book-form-title"
              className="font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100"
            >
              {isEdit ? "Edit Library Book" : "Add New Book to Library"}
            </h2>
            <p className="mt-0.5 font-sans text-xs text-slate-500">
              Cover image, details, description, and available copies are visible to all SCOT staff.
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

        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {/* Cover Image Upload Row */}
          <div className="mb-5 flex flex-col gap-4 rounded-xl border border-slate-200/80 bg-muted/30 p-3.5 sm:flex-row sm:items-center dark:border-border">
            <BookCover
              title={title || "Book Cover"}
              author={author || "Author"}
              category={category}
              coverImageUrl={coverImageUrl}
              size="thumb"
              className="h-24 w-18 rounded-xl"
            />
            <div className="min-w-0 flex-1">
              <p className="font-sans text-xs font-semibold text-slate-800 dark:text-slate-100">
                Book Cover Image
              </p>
              <p className="mt-0.5 font-sans text-[11px] text-slate-500">
                JPG, PNG, or WebP up to 2 MB. Displayed in the employee Library catalog.
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => handleImagePick(e.target.files?.[0] ?? null)}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium"
                >
                  <ImagePlus className="size-3.5" />
                  {coverImageUrl ? "Change image" : "Upload cover"}
                </button>
                {coverImageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setCoverImageUrl(null);
                      setCoverFileName("");
                    }}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    <Trash2 className="size-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-xs font-medium">
                Book Title <span className="text-rose-500">*</span>
              </span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Clean Architecture: A Craftsman's Guide"
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium">
                Author <span className="text-rose-500">*</span>
              </span>
              <input
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="e.g. Robert C. Martin"
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium">Category / Genre</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputClass}
              >
                {LIBRARY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium">
                Book Code{" "}
                <span className="font-normal text-slate-400">(auto if blank)</span>
              </span>
              <input
                value={bookCode}
                onChange={(e) => setBookCode(e.target.value.toUpperCase())}
                placeholder="e.g. LIB-0001"
                className={`${inputClass} font-mono`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium">ISBN</span>
              <input
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
                placeholder="e.g. 978-0134494166"
                className={`${inputClass} font-mono`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium">
                Total Quantity <span className="text-rose-500">*</span>
              </span>
              <input
                type="number"
                min={isEdit ? issuedQty : 1}
                max={1000}
                value={totalQty}
                onChange={(e) => setTotalQty(e.target.value)}
                className={inputClass}
              />
              {isEdit && (
                <p className="text-[11px] text-slate-500">
                  {issuedQty} currently borrowed ·{" "}
                  {previewAvailable !== null
                    ? `${previewAvailable} available after save`
                    : "Increase quantity"}
                </p>
              )}
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium">Shelf / Rack Location</span>
              <input
                value={shelfLocation}
                onChange={(e) => setShelfLocation(e.target.value)}
                placeholder="e.g. Rack A · Shelf 2"
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium">Publisher</span>
              <input
                value={publisher}
                onChange={(e) => setPublisher(e.target.value)}
                placeholder="e.g. Pearson / O'Reilly"
                className={inputClass}
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Year</span>
                <input
                  type="number"
                  min={1450}
                  max={2100}
                  value={publicationYear}
                  onChange={(e) => setPublicationYear(e.target.value)}
                  placeholder="2024"
                  className={inputClass}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Edition</span>
                <input
                  value={edition}
                  onChange={(e) => setEdition(e.target.value)}
                  placeholder="3rd Ed."
                  className={inputClass}
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium">Language</span>
              <input
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                placeholder="English"
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-xs font-medium">
                Short Description{" "}
                <span className="font-normal text-slate-400">(visible to employees)</span>
              </span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief overview of what this book covers and who will find it helpful…"
                className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-2 border-t border-slate-200/80 bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6 sm:pb-3 dark:border-border [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
          <button
            type="button"
            onClick={onClose}
            className="btn-outline px-4 text-sm font-medium"
          >
            Cancel
          </button>
          <WriteButton
            type="button"
            pending={pending}
            onClick={() => void handleSubmit()}
            className="btn-primary px-5 text-sm font-semibold"
          >
            {isEdit ? "Save Changes" : "Add Book"}
          </WriteButton>
        </div>
      </motion.div>
    </motion.div>
  );
}
