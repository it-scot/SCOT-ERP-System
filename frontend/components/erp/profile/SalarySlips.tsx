"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Download, Loader2, Lock, Plus, Receipt, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDeleteSalarySlip, useSalarySlips, useUploadSalarySlip } from "@/hooks/use-salary-slips";
import { useSettings } from "@/hooks/use-settings";
import { DOCUMENT_ACCEPT, assertDocumentFile } from "@/lib/files";
import { downloadFromUrl } from "@/lib/profile";
import {
  SALARY_MONTHS,
  fetchSalarySlipFile,
  groupSalarySlips,
  salaryMonthLabel,
  salaryYearOptions,
  type SalarySlip,
} from "@/lib/salary-slips";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { formatProfileDate, formatStaffCardName, type Role, type UserDetail } from "@/lib/users";

export function SalarySlips({
  user,
  actorId,
  actorRole,
  canUpload = false,
}: {
  user: Pick<UserDetail, "id" | "fullName" | "employeeId">;
  actorId?: string | null;
  actorRole?: Role | null;
  canUpload?: boolean;
}) {
  const actor = actorId && actorRole ? { id: actorId, role: actorRole } : null;
  const slipsQuery = useSalarySlips(user.id, actor);
  const upload = useUploadSalarySlip(user.id);
  const remove = useDeleteSalarySlip(user.id);
  const [open, setOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<SalarySlip | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const groups = useMemo(
    () => groupSalarySlips(slipsQuery.data ?? []),
    [slipsQuery.data],
  );

  const download = async (slip: SalarySlip) => {
    if (slip.fileUrl?.startsWith("data:") || slip.fileUrl?.startsWith("http")) {
      downloadFromUrl(slip.fileUrl, slip.fileName);
      toast.success("Download started");
      return;
    }
    if (!actor) {
      toast.error("Salary slip is not available to download");
      return;
    }
    setDownloadingId(slip.id);
    try {
      const file = await fetchSalarySlipFile(slip.id, actor.id);
      if (file.fileUrl?.startsWith("data:") || file.fileUrl?.startsWith("http")) {
        downloadFromUrl(file.fileUrl, file.fileName || slip.fileName);
        toast.success("Download started");
        return;
      }
      toast.error("Salary slip is not available to download");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not download salary slip",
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
              Salary slips
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
              <Lock className="size-2.5" />
              Private
            </span>
          </div>
          <p className="mt-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
            {canUpload
              ? "Choose a year and month, then upload a PDF or Word slip. Uploading that month again removes the previous file."
              : "Newest year first. Within each year, months run from January to December."}
          </p>
        </div>
        {canUpload && actor && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            <Plus className="size-3.5" />
            Upload salary slip
          </button>
        )}
      </div>

      <div className="mt-4 space-y-5">
        {slipsQuery.isLoading &&
          Array.from({ length: 2 }).map((_, index) => (
            <div key={index} className="h-20 animate-pulse rounded-xl bg-muted" />
          ))}
        {slipsQuery.isError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 dark:border-rose-900 dark:bg-rose-950/40">
            <p className="font-sans text-sm text-rose-700 dark:text-rose-300">
              {slipsQuery.error instanceof Error
                ? slipsQuery.error.message
                : "Could not load salary slips."}
            </p>
            <button
              type="button"
              onClick={() => void slipsQuery.refetch()}
              className="btn-outline mt-2 h-8 rounded-lg px-3 text-xs font-medium cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}
        {!slipsQuery.isLoading && !slipsQuery.isError && groups.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center dark:border-slate-700">
            <Receipt className="mx-auto size-8 text-slate-400" />
            <p className="mt-2 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
              No salary slips yet
            </p>
            <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
              {canUpload
                ? "Upload the first slip for this staff member."
                : "Slips uploaded by HR will appear here."}
            </p>
          </div>
        )}
        {groups.map((group) => (
          <div key={group.year} className="space-y-2">
            <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {group.year}
            </h3>
            <AnimatePresence>
              {group.slips.map((slip, index) => (
                <motion.article
                  key={slip.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ delay: index * 0.03 }}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-muted/30 p-4 sm:flex-row sm:items-center dark:border-border"
                >
                  <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#071b3c] text-[#f4b700]">
                    <Receipt className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {salaryMonthLabel(slip.month)} {slip.year}
                    </p>
                    <p className="truncate font-sans text-xs text-slate-500 dark:text-slate-400">
                      {slip.fileName}
                      {" · "}
                      Updated {formatProfileDate(slip.updatedAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={downloadingId === slip.id}
                      onClick={() => void download(slip)}
                      className="btn-outline inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                      {downloadingId === slip.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Download className="size-3.5" />
                      )}
                      {downloadingId === slip.id ? "Loading…" : "Download"}
                    </button>
                    {canUpload && (
                      <button
                        type="button"
                        aria-label={`Remove ${salaryMonthLabel(slip.month)} ${slip.year} salary slip`}
                        onClick={() => setPendingDelete(slip)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-sm font-medium text-rose-700 transition-all hover:scale-[1.02] hover:bg-rose-100 active:scale-[0.98] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70 cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                        <span className="hidden sm:inline">Remove</span>
                      </button>
                    )}
                  </div>
                </motion.article>
              ))}
            </AnimatePresence>
          </div>
        ))}
      </div>

      <AlertDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(next) => {
          if (!next && !remove.isPending) setPendingDelete(null);
        }}
      >
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this salary slip?</AlertDialogTitle>
            <AlertDialogDescription>
              This deletes the file for that month. You can upload a new slip afterwards.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {pendingDelete && (
            <div className="rounded-xl border border-slate-200/80 bg-muted/40 p-3 dark:border-border">
              <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                {salaryMonthLabel(pendingDelete.month)} {pendingDelete.year}
              </p>
              <p className="mt-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
                {pendingDelete.fileName}
              </p>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
            <WriteButton
              type="button"
              pending={remove.isPending}
              disabled={!pendingDelete || !actor}
              onClick={() => {
                if (!pendingDelete || !actor) return;
                return remove
                  .mutateAsync({
                    id: pendingDelete.id,
                    actorUserId: actor.id,
                    actorRole: actor.role,
                  })
                  .then(() => setPendingDelete(null));
              }}
              className="inline-flex h-9 items-center justify-center rounded-md bg-rose-600 px-4 text-sm font-medium text-white transition-all hover:scale-[1.02] hover:bg-rose-700 active:scale-[0.98] disabled:opacity-50 dark:bg-rose-700 dark:hover:bg-rose-600"
            >
              {remove.isPending ? "Removing…" : "Remove"}
            </WriteButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {canUpload && actor && (
        <UploadSalarySlipDialog
          open={open}
          onOpenChange={setOpen}
          user={user}
          actor={actor}
          slips={slipsQuery.data ?? []}
          uploading={upload.isPending}
          onUpload={(payload) => upload.mutateAsync(payload)}
        />
      )}
    </motion.section>
  );
}

function UploadSalarySlipDialog({
  open,
  onOpenChange,
  user,
  actor,
  slips,
  uploading,
  onUpload,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: Pick<UserDetail, "id" | "fullName" | "employeeId">;
  actor: { id: string; role: Role };
  slips: SalarySlip[];
  uploading: boolean;
  onUpload: (payload: {
    userId: string;
    year: number;
    month: number;
    fileUrl: string;
    fileName: string;
    uploadedById: string;
    actorRole: Role;
  }) => Promise<unknown>;
}) {
  const { data: settings } = useSettings();
  const maxDocumentSizeMB = settings?.maxDocumentSizeMB ?? DEFAULT_SETTINGS.maxDocumentSizeMB;
  const years = useMemo(() => salaryYearOptions(), []);
  const [year, setYear] = useState(years[0] ?? new Date().getFullYear());
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [fileName, setFileName] = useState("");
  const [fileUrl, setFileUrl] = useState<string | undefined>();

  useEffect(() => {
    if (!open) return;
    const now = new Date();
    setYear(now.getFullYear());
    setMonth(now.getMonth() + 1);
    setFileName("");
    setFileUrl(undefined);
  }, [open]);

  const existing = slips.find((slip) => slip.year === year && slip.month === month);

  const submit = async () => {
    if (!fileName.trim() || !fileUrl) {
      toast.error("Attach a salary slip");
      return;
    }
    await onUpload({
      userId: user.id,
      year,
      month,
      fileName: fileName.trim(),
      fileUrl,
      uploadedById: actor.id,
      actorRole: actor.role,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Upload salary slip</DialogTitle>
          <DialogDescription>
            Adds a private slip to {formatStaffCardName(user)}&apos;s profile. The same year and
            month replaces the file already stored.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 py-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label>Year</Label>
              <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {years.map((option) => (
                    <SelectItem key={option} value={String(option)}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>Month</Label>
              <Select value={String(month)} onValueChange={(value) => setMonth(Number(value))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SALARY_MONTHS.map((option) => (
                    <SelectItem key={option.value} value={String(option.value)}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {existing && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 font-sans text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              {salaryMonthLabel(existing.month)} {existing.year} already has {existing.fileName}.
              Uploading will remove that file and store the new one.
            </p>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="salary-slip-file">Salary slip</Label>
            <input
              id="salary-slip-file"
              type="file"
              accept={DOCUMENT_ACCEPT}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                try {
                  assertDocumentFile(file, maxDocumentSizeMB);
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Invalid salary slip");
                  return;
                }
                setFileName(file.name);
                const reader = new FileReader();
                reader.onload = () => setFileUrl(String(reader.result));
                reader.readAsDataURL(file);
              }}
              className="block w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-sans text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#071b3c] file:px-3 file:py-1 file:text-xs file:font-medium file:text-white dark:border-border dark:bg-card dark:text-slate-200"
            />
            {fileName && (
              <p className="font-sans text-xs text-slate-500 dark:text-slate-400">{fileName}</p>
            )}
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
            {uploading ? "Uploading…" : existing ? "Replace" : "Upload"}
          </WriteButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
