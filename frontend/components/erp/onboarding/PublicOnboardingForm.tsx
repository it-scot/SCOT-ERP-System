"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { CheckCircle2, FileUp, Moon, Sun, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useTheme } from "@/components/erp/ThemeProvider";
import { WriteButton, useSubmitGuard } from "@/components/erp/WriteButton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useCompletePublicOnboarding,
  useDeletePublicOnboardingDocument,
  usePublicOnboarding,
  useSavePublicOnboardingProfile,
  useUploadPublicOnboardingDocument,
} from "@/hooks/use-onboarding";
import { ApiError } from "@/lib/api";
import {
  PHOTO_EXTENSIONS,
  assertDocumentFile,
  fileExtension,
  readFileAsDataUrl,
} from "@/lib/files";
import {
  CV_ACCEPT,
  DOCUMENT_KIND_LABELS,
  PUBLIC_DOCUMENT_FIELDS,
  SCAN_ACCEPT,
} from "@/lib/onboarding";
import type { EmployeeDocumentKind } from "@/lib/users";

function assertScanFile(file: File, maxSizeMB: number) {
  const ext = fileExtension(file.name);
  const mimeOk =
    file.type === "image/jpeg" ||
    file.type === "image/png" ||
    file.type === "image/webp" ||
    file.type === "application/pdf" ||
    PHOTO_EXTENSIONS.has(ext) ||
    ext === "pdf";
  if (!mimeOk) throw new Error("Scans must be JPG, PNG, WEBP, or PDF");
  if (file.size > maxSizeMB * 1024 * 1024) {
    throw new Error(`Files must be ${maxSizeMB} MB or smaller`);
  }
}

export function PublicOnboardingForm({ token }: { token: string }) {
  const { toggle } = useTheme();
  const inviteQuery = usePublicOnboarding(token);
  const saveProfile = useSavePublicOnboardingProfile(token);
  const uploadDoc = useUploadPublicOnboardingDocument(token);
  const deleteDoc = useDeletePublicOnboardingDocument(token);
  const complete = useCompletePublicOnboarding(token);
  const guard = useSubmitGuard(
    saveProfile.isPending || uploadDoc.isPending || complete.isPending,
  );

  const invite = inviteQuery.data;
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [fullName, setFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const hydratedToken = useRef<string | null>(null);
  useEffect(() => {
    if (!invite || hydratedToken.current === token) return;
    hydratedToken.current = token;
    setFirstName(invite.firstName ?? "");
    setLastName(invite.lastName ?? "");
    setFullName(invite.fullName ?? "");
    setDateOfBirth(invite.dateOfBirth ?? "");
  }, [invite, token]);

  const docsByKind = useMemo(() => {
    const map = new Map<EmployeeDocumentKind, typeof invite extends undefined ? never : NonNullable<typeof invite>["documents"]>();
    for (const field of PUBLIC_DOCUMENT_FIELDS) map.set(field.kind, []);
    for (const doc of invite?.documents ?? []) {
      const list = map.get(doc.kind) ?? [];
      list.push(doc);
      map.set(doc.kind, list);
    }
    return map;
  }, [invite?.documents]);

  const closed =
    invite &&
    (invite.status === "CONFIRMED" ||
      invite.status === "ENROLLED" ||
      invite.status === "CANCELLED" ||
      !invite.open);

  const onUpload = (kind: EmployeeDocumentKind, file: File | undefined) => {
    if (!file || !invite) return;
    void guard.run(async () => {
      try {
        if (kind === "CV") assertDocumentFile(file, invite.maxDocumentSizeMB);
        else assertScanFile(file, invite.maxDocumentSizeMB);
        const fileUrl = await readFileAsDataUrl(file);
        await uploadDoc.mutateAsync({ kind, fileName: file.name, fileUrl });
        toast.success(`${DOCUMENT_KIND_LABELS[kind]} uploaded`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not upload file");
      }
    });
  };

  const onRemove = (documentId: string) => {
    void guard.run(async () => {
      try {
        await deleteDoc.mutateAsync(documentId);
        toast.success("File removed");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not remove file");
      }
    });
  };

  const onSubmit = () => {
    void guard.run(async () => {
      try {
        if (!firstName.trim() || !lastName.trim() || !fullName.trim() || !dateOfBirth) {
          toast.error("Preferred name, full name, and date of birth are required");
          return;
        }
        await saveProfile.mutateAsync({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          fullName: fullName.trim(),
          dateOfBirth,
        });
        await complete.mutateAsync();
      } catch (error) {
        toast.error(
          error instanceof ApiError || error instanceof Error
            ? error.message
            : "Could not submit the form",
        );
      }
    });
  };

  return (
    <div className="min-h-screen bg-[#f0f3ff] dark:bg-background">
      <header className="glass sticky top-0 z-30 flex h-16 items-center gap-3 border-x-0 border-t-0 px-4 sm:px-6">
        <div className="relative size-9 shrink-0 overflow-hidden rounded-lg bg-white ring-1 ring-border/60">
          <Image src="/logo.jpg" alt="SCOT Campus" width={36} height={36} className="size-9 object-contain p-0.5" priority />
        </div>
        <div className="min-w-0 leading-tight">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">SCOT Campus</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Employee onboarding</p>
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-label="Toggle theme"
          className="relative ml-auto flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border bg-muted px-1"
        >
          <span className="grid size-6 place-items-center rounded-full bg-card shadow-sm transition-[margin] duration-300 dark:ml-auto">
            <Sun className="size-3.5 text-pending dark:hidden" />
            <Moon className="hidden size-3.5 dark:block" />
          </span>
        </button>
      </header>

      <main className="mx-auto w-full max-w-3xl p-4 sm:p-6">
        {inviteQuery.isLoading && (
          <div className="h-64 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
        )}
        {inviteQuery.isError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            {inviteQuery.error instanceof Error
              ? inviteQuery.error.message
              : "This onboarding link could not be opened."}
          </div>
        )}

        {invite && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90 sm:p-7"
          >
            <p className="text-xs font-medium tracking-wider text-steel uppercase dark:text-primary">
              Joining form
            </p>
            <h1 className="mt-1 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {invite.expectedName ? `Welcome, ${invite.expectedName}` : "Complete your joining details"}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Joining date {invite.joiningDate}. Upload clear scans. Required items are marked *.
            </p>

            {invite.status === "SUBMITTED" && invite.open && (
              <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                Your form is submitted. You can still update files until HR confirms.
              </p>
            )}

            {closed && (
              <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-5 text-center dark:border-emerald-900 dark:bg-emerald-950/30">
                <CheckCircle2 className="mx-auto size-8 text-emerald-600" />
                <p className="mt-2 text-sm font-medium text-emerald-800 dark:text-emerald-200">
                  {invite.status === "CANCELLED"
                    ? "This invitation was cancelled."
                    : "Your onboarding form is complete. HR will continue the joining process."}
                </p>
              </div>
            )}

            {!closed && (
              <div className="mt-6 space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="firstName">Preferred first name *</Label>
                    <Input
                      id="firstName"
                      value={firstName}
                      onChange={(event) => setFirstName(event.target.value)}
                      className="mt-1.5"
                    />
                  </div>
                  <div>
                    <Label htmlFor="lastName">Preferred last name *</Label>
                    <Input
                      id="lastName"
                      value={lastName}
                      onChange={(event) => setLastName(event.target.value)}
                      className="mt-1.5"
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="fullName">Full name *</Label>
                  <Input
                    id="fullName"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="dob">Date of birth *</Label>
                  <Input
                    id="dob"
                    type="date"
                    value={dateOfBirth}
                    onChange={(event) => setDateOfBirth(event.target.value)}
                    className="mt-1.5"
                  />
                </div>

                <div className="space-y-3">
                  {PUBLIC_DOCUMENT_FIELDS.map((field) => {
                    const files = docsByKind.get(field.kind) ?? [];
                    return (
                      <div
                        key={field.kind}
                        className="rounded-xl border border-slate-200/80 bg-muted/30 p-4 dark:border-border"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {DOCUMENT_KIND_LABELS[field.kind]}
                              {field.required ? " *" : ""}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{field.hint}</p>
                          </div>
                          <label className="btn-outline inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-medium">
                            <FileUp className="size-3.5" />
                            {field.multiple ? "Add files" : files.length ? "Replace" : "Upload"}
                            <input
                              type="file"
                              accept={field.kind === "CV" ? CV_ACCEPT : SCAN_ACCEPT}
                              multiple={field.multiple}
                              className="hidden"
                              onChange={(event) => {
                                const selected = Array.from(event.target.files ?? []);
                                event.target.value = "";
                                for (const file of selected) onUpload(field.kind, file);
                              }}
                            />
                          </label>
                        </div>
                        {files.length > 0 && (
                          <ul className="mt-3 space-y-2">
                            {files.map((file) => (
                              <li
                                key={file.id}
                                className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm dark:bg-card"
                              >
                                <span className="min-w-0 truncate">{file.fileName}</span>
                                <button
                                  type="button"
                                  onClick={() => onRemove(file.id)}
                                  className="grid size-8 place-items-center rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                  aria-label={`Remove ${file.fileName}`}
                                >
                                  <Trash2 className="size-4" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>

                <WriteButton
                  type="button"
                  pending={guard.pending}
                  onClick={onSubmit}
                  className="btn-primary h-11 w-full rounded-xl text-sm font-medium hover:scale-[1.02] active:scale-[0.98]"
                >
                  {invite.status === "SUBMITTED" ? "Update submission" : "Submit onboarding form"}
                </WriteButton>
              </div>
            )}
          </motion.section>
        )}
      </main>
    </div>
  );
}
