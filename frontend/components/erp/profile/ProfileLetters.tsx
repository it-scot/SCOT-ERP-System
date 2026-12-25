"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Download, FileBadge, Loader2, Lock, Plus, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  AlertDialog,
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
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { DashboardView } from "@/lib/dashboard-view";
import {
  fetchLetterFile,
  LETTER_TYPE_BADGE,
  LETTER_TYPE_LABELS,
  LETTER_TYPES,
  type CreateLetterPayload,
  type LetterType,
  type StaffLetter,
} from "@/lib/letters";
import { downloadFromUrl } from "@/lib/profile";
import { DOCUMENT_ACCEPT, assertDocumentFile } from "@/lib/files";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { formatProfileDate, formatStaffCardName, type UserDetail } from "@/lib/users";
import { useSettings } from "@/hooks/use-settings";
import { cn } from "@/lib/utils";

export function ProfileLetters({
  user,
  letters,
  loading,
  canUpload = false,
  actorView,
  uploaderId,
  uploading = false,
  onUpload,
  deleting = false,
  onDelete,
}: {
  user: Pick<UserDetail, "id" | "fullName" | "employeeId">;
  letters: StaffLetter[];
  loading: boolean;
  canUpload?: boolean;
  actorView?: DashboardView;
  uploaderId?: string;
  uploading?: boolean;
  onUpload?: (payload: CreateLetterPayload) => Promise<unknown>;
  deleting?: boolean;
  onDelete?: (letter: StaffLetter) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<StaffLetter | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const canDelete = Boolean(canUpload && onDelete);

  const download = async (letter: StaffLetter) => {
    if (letter.fileUrl?.startsWith("data:") || letter.fileUrl?.startsWith("http")) {
      downloadFromUrl(letter.fileUrl, letter.fileName);
      toast.success("Download started");
      return;
    }
    setDownloadingId(letter.id);
    try {
      const file = await fetchLetterFile(letter.id);
      if (file.fileUrl?.startsWith("data:") || file.fileUrl?.startsWith("http")) {
        downloadFromUrl(file.fileUrl, file.fileName || letter.fileName);
        toast.success("Download started");
        return;
      }
      toast.error("Letter file is not available to download");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not download letter file",
      );
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90"
    >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {canUpload ? "Official letters" : "My letters"}
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
              <Lock className="size-2.5" />
              Private
            </span>
          </div>
          <p className="mt-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
            {canUpload
              ? "You can upload official letters for this staff record. Employees may only view and download."
              : "Official HR letters. You can view and download only."}
          </p>
        </div>
        {canUpload && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            <Plus className="size-3.5" />
            Upload letter
          </button>
        )}
      </div>

      <div className="mt-4 space-y-3">
        {loading &&
          Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-20 animate-pulse rounded-xl bg-muted" />
          ))}
        {!loading && letters.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center dark:border-slate-700">
            <FileBadge className="mx-auto size-8 text-slate-400" />
            <p className="mt-2 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
              No letters yet
            </p>
            <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
              {canUpload
                ? "Upload an appointment, confirmation, or other official letter."
                : "Letters added by HR, Admin & Logistics, or DI will appear here."}
            </p>
          </div>
        )}
        <AnimatePresence>
          {!loading &&
            letters.map((letter, index) => (
              <motion.article
                key={letter.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ delay: index * 0.04 }}
                className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-muted/30 p-4 sm:flex-row sm:items-center dark:border-border"
              >
                <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#071b3c] text-[#f4b700]">
                  <FileBadge className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex rounded-full border px-3 py-1 text-xs font-medium",
                        LETTER_TYPE_BADGE[letter.type],
                      )}
                    >
                      {LETTER_TYPE_LABELS[letter.type]}
                    </span>
                    <span className="font-sans text-xs text-slate-500 dark:text-slate-400">
                      {formatProfileDate(letter.issuedAt)}
                    </span>
                  </div>
                  <p className="mt-1 truncate font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {letter.title}
                  </p>
                  <p className="break-words [overflow-wrap:anywhere] font-sans text-xs text-slate-500 dark:text-slate-400">
                    Uploaded by {formatStaffCardName(letter.uploadedBy)} · {letter.fileName}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={downloadingId === letter.id}
                    onClick={() => void download(letter)}
                    className="btn-outline inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                  >
                    {downloadingId === letter.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Download className="size-3.5" />
                    )}
                    {downloadingId === letter.id ? "Loading…" : "Download"}
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      aria-label={`Delete ${letter.fileName}`}
                      onClick={() => setPendingDelete(letter)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-sm font-medium text-rose-700 transition-all hover:scale-[1.02] hover:bg-rose-100 active:scale-[0.98] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
                    >
                      <Trash2 className="size-3.5" />
                      <span className="hidden sm:inline">Delete</span>
                    </button>
                  )}
                </div>
              </motion.article>
            ))}
        </AnimatePresence>
      </div>

      <AlertDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(next) => {
          if (!next && !deleting) setPendingDelete(null);
        }}
      >
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this letter?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this letter? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {pendingDelete && (
            <div className="rounded-xl border border-slate-200/80 bg-muted/40 p-3 dark:border-border">
              <span
                className={cn(
                  "inline-flex rounded-full border px-3 py-1 text-xs font-medium",
                  LETTER_TYPE_BADGE[pendingDelete.type],
                )}
              >
                {LETTER_TYPE_LABELS[pendingDelete.type]}
              </span>
              <p className="mt-2 font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                {pendingDelete.title}
              </p>
              <p className="mt-0.5 break-words [overflow-wrap:anywhere] font-sans text-xs text-slate-500 dark:text-slate-400">
                {pendingDelete.fileName}
              </p>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <WriteButton
              type="button"
              pending={deleting}
              disabled={!pendingDelete}
              onClick={() => {
                if (!pendingDelete || !onDelete) return;
                return onDelete(pendingDelete)
                  .then(() => setPendingDelete(null))
                  .catch(() => undefined);
              }}
              className="inline-flex h-9 items-center justify-center rounded-md bg-rose-600 px-4 text-sm font-medium text-white transition-all hover:scale-[1.02] hover:bg-rose-700 active:scale-[0.98] disabled:opacity-50 dark:bg-rose-700 dark:hover:bg-rose-600"
            >
              {deleting ? "Deleting…" : "Delete"}
            </WriteButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {canUpload && actorView && onUpload && uploaderId && (
        <UploadLetterDialog
          open={open}
          onOpenChange={setOpen}
          user={user}
          actorView={actorView}
          uploaderId={uploaderId}
          uploading={uploading}
          onUpload={onUpload}
        />
      )}
    </motion.section>
  );
}

function UploadLetterDialog({
  open,
  onOpenChange,
  user,
  actorView,
  uploaderId,
  uploading,
  onUpload,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: Pick<UserDetail, "id" | "fullName" | "employeeId">;
  actorView: DashboardView;
  uploaderId: string;
  uploading: boolean;
  onUpload: (payload: CreateLetterPayload) => Promise<unknown>;
}) {
  const { data: settings } = useSettings();
  const maxDocumentSizeMB = settings?.maxDocumentSizeMB ?? DEFAULT_SETTINGS.maxDocumentSizeMB;
  const [type, setType] = useState<LetterType>("APPOINTMENT");
  const [title, setTitle] = useState("");
  const [issuedAt, setIssuedAt] = useState("");
  const [notes, setNotes] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileUrl, setFileUrl] = useState<string | undefined>();

  const reset = () => {
    setType("APPOINTMENT");
    setTitle("");
    setIssuedAt("");
    setNotes("");
    setFileName("");
    setFileUrl(undefined);
  };

  const submit = async () => {
    if (!title.trim()) {
      toast.error("Enter a letter title");
      return;
    }
    if (!issuedAt) {
      toast.error("Choose an issue date");
      return;
    }
    if (!fileName.trim()) {
      toast.error("Attach a letter file (or type a file name)");
      return;
    }
    await onUpload({
      userId: user.id,
      type,
      title: title.trim(),
      issuedAt,
      fileName: fileName.trim(),
      fileUrl,
      notes: notes.trim() || undefined,
      uploadedById: uploaderId,
      actorRole: actorView,
    });
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Upload official letter</DialogTitle>
          <DialogDescription>
            Adds a private letter to {formatStaffCardName(user)}'s profile. Employees can only
            download it.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 py-2">
          <div className="grid gap-1.5">
            <Label>Letter type</Label>
            <Select value={type} onValueChange={(value) => setType(value as LetterType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LETTER_TYPES.map((option) => (
                  <SelectItem key={option} value={option}>
                    {LETTER_TYPE_LABELS[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="letter-title">Title</Label>
            <Input
              id="letter-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Letter of Appointment"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="letter-date">Issue date</Label>
            <DatePicker
              id="letter-date"
              value={issuedAt}
              onChange={setIssuedAt}
              className="h-9 rounded-md"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="letter-file">Letter file</Label>
            <Input
              id="letter-file"
              type="file"
              accept={DOCUMENT_ACCEPT}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                try {
                  assertDocumentFile(file, maxDocumentSizeMB);
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Invalid letter file");
                  return;
                }
                setFileName(file.name);
                const reader = new FileReader();
                reader.onload = () => setFileUrl(String(reader.result));
                reader.readAsDataURL(file);
              }}
            />
            {fileName && (
              <p className="font-sans text-xs text-slate-500 dark:text-slate-400">{fileName}</p>
            )}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="letter-notes">Notes (optional)</Label>
            <Textarea
              id="letter-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="min-h-20"
            />
          </div>
        </div>
        <DialogFooter>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="btn-outline h-9 rounded-lg px-3 text-sm font-medium cursor-pointer"
          >
            Cancel
          </button>
          <WriteButton
            type="button"
            pending={uploading}
            onClick={() => submit()}
            className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            <Upload className="size-3.5" />
            {uploading ? "Uploading…" : "Upload"}
          </WriteButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
