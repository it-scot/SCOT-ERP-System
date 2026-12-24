"use client";

import { motion } from "framer-motion";
import { Download, Eye, FileText, Upload } from "lucide-react";
import { useRef, type ChangeEvent } from "react";
import { toast } from "sonner";
import { useSubmitGuard } from "@/components/erp/WriteButton";
import { DOCUMENT_ACCEPT, assertDocumentFile } from "@/lib/files";
import { cvFileToDataUrl, downloadFromUrl, openFileInNewTab } from "@/lib/profile";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { formatProfileDate, type UserDetail } from "@/lib/users";
import { useSettings } from "@/hooks/use-settings";
import { OnboardingDocuments } from "@/components/erp/profile/OnboardingDocuments";
import { RequestDocuments } from "@/components/erp/profile/RequestDocuments";
import { SalarySlips } from "@/components/erp/profile/SalarySlips";

export function ProfileFiles({
  user,
  saving,
  onUploadCv,
}: {
  user: UserDetail;
  saving: boolean;
  onUploadCv: (payload: { cvUrl: string; cvFileName: string }) => Promise<unknown>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const guard = useSubmitGuard(saving);
  const hasCv = Boolean(user.cvFileName || user.cvUrl);
  const { data: settings } = useSettings();
  const maxDocumentSizeMB = settings?.maxDocumentSizeMB ?? DEFAULT_SETTINGS.maxDocumentSizeMB;

  const onPick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    void guard.run(async () => {
      try {
        assertDocumentFile(file, maxDocumentSizeMB);
        const cvUrl = await cvFileToDataUrl(file);
        await onUploadCv({ cvUrl, cvFileName: file.name });
        toast.success("CV uploaded");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not upload CV");
      }
    });
  };

  const download = () => {
    if (user.cvUrl?.startsWith("data:") || user.cvUrl?.startsWith("http")) {
      downloadFromUrl(user.cvUrl, user.cvFileName || "cv.pdf");
      toast.success("Download started");
      return;
    }
    toast.error("CV file is not available to download");
  };

  return (
    <div className="space-y-5">
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            My files
          </h2>
          <p className="mt-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
            Upload a PDF, DOC, or DOCX up to {maxDocumentSizeMB} MB.
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={DOCUMENT_ACCEPT}
          className="hidden"
          onChange={(event) => void onPick(event)}
        />
        <button
          type="button"
          disabled={guard.pending}
          onClick={() => inputRef.current?.click()}
          className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
        >
          <Upload className="size-3.5" />
          {hasCv ? "Replace CV" : "Upload CV"}
        </button>
      </div>

      {hasCv ? (
        <div className="mt-5 flex flex-col gap-4 rounded-xl border border-slate-200/80 bg-muted/40 p-4 sm:flex-row sm:items-center dark:border-border">
          <div className="grid size-12 place-items-center rounded-xl bg-[#071b3c] text-[#f4b700]">
            <FileText className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
              {user.cvFileName || "Curriculum Vitae"}
            </p>
            <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
              Last updated {formatProfileDate(user.updatedAt)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (user.cvUrl?.startsWith("data:") || user.cvUrl?.startsWith("http")) {
                  openFileInNewTab(user.cvUrl, user.cvFileName || "cv.pdf");
                  return;
                }
                toast.error("CV file is not available to view");
              }}
              className="btn-outline inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <Eye className="size-3.5" />
              View
            </button>
            <button
              type="button"
              onClick={download}
              className="btn-outline inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <Download className="size-3.5" />
              Download
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-muted/30 px-4 py-10 text-center dark:border-slate-700">
          <FileText className="mx-auto size-8 text-slate-400" />
          <p className="mt-2 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
            No CV on file
          </p>
          <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
            Upload a PDF or Word document to keep it with your profile.
          </p>
        </div>
      )}
      <OnboardingDocuments documents={user.employeeDocuments} excludeCv={hasCv} />
      <RequestDocuments userId={user.id} actorId={user.id} actorRole={user.role} />
    </motion.section>
    <SalarySlips user={user} actorId={user.id} actorRole={user.role} />
    </div>
  );
}
