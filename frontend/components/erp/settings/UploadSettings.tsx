"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { useSubmitGuard, WriteButton } from "@/components/erp/WriteButton";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { BookingLeadTimesSettings } from "@/components/erp/settings/BookingLeadTimesSettings";
import { FacilityAssetLinksSettings } from "@/components/erp/settings/FacilityAssetLinksSettings";
import { RoleLimitsSettings } from "@/components/erp/settings/RoleLimitsSettings";
import { WorkingShiftsSettings } from "@/components/erp/settings/WorkingShiftsSettings";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSettings, useUpdateSettings } from "@/hooks/use-settings";
import {
  canManageBookingLeadTimes,
  canManageCampusLogo,
  canManageLeavePolicy,
  canManageRoleLimits,
  canManageUploadLimits,
  canManageWorkingShifts,
  hasSettingsSections,
  isAdminDashboard,
} from "@/lib/dashboard-view";
import {
  assertPdfFile,
  assertPhotoFile,
  PDF_ACCEPT,
  PHOTO_ACCEPT,
  readFileAsDataUrl,
} from "@/lib/files";
import { fileToCompressedDataUrl } from "@/lib/profile";
import { DEFAULT_SETTINGS } from "@/lib/settings";

export function UploadSettings() {
  const router = useRouter();
  const { view, ready } = useDashboardView();
  const settingsQuery = useSettings();
  const updateSettings = useUpdateSettings();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const policyInputRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState(String(DEFAULT_SETTINGS.maxPhotoSizeMB));
  const [document, setDocument] = useState(String(DEFAULT_SETTINGS.maxDocumentSizeMB));
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [pendingLogo, setPendingLogo] = useState<string | null>(null);
  const [confirmLogoOpen, setConfirmLogoOpen] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [policyBusy, setPolicyBusy] = useState(false);
  const policyGuard = useSubmitGuard(policyBusy || updateSettings.isPending);

  const showLimits = canManageUploadLimits(view);
  const showLeadTimes = canManageBookingLeadTimes(view);
  const showLogo = canManageCampusLogo(view);
  const showPolicy = canManageLeavePolicy(view);
  const showRoleLimits = canManageRoleLimits(view);
  const showWorkingShifts = canManageWorkingShifts(view);
  const showAnySection = hasSettingsSections(view);

  useEffect(() => {
    if (!ready) return;
    if (!isAdminDashboard(view)) {
      router.replace("/");
    }
  }, [ready, router, view]);

  useEffect(() => {
    if (!settingsQuery.data) return;
    setPhoto(String(settingsQuery.data.maxPhotoSizeMB));
    setDocument(String(settingsQuery.data.maxDocumentSizeMB));
    setLogoPreview(settingsQuery.data.campusLogoUrl ?? null);
  }, [settingsQuery.data]);

  if (!ready || !isAdminDashboard(view)) {
    return null;
  }

  const policyName = settingsQuery.data?.leavePolicyFileName;
  const hasPolicy = Boolean(settingsQuery.data?.leavePolicyPdfUrl);

  const resetLogoPicker = () => {
    if (logoInputRef.current) logoInputRef.current.value = "";
  };

  const discardPendingLogo = () => {
    setPendingLogo(null);
    setConfirmLogoOpen(false);
    resetLogoPicker();
  };

  const saveLimits = () => {
    if (!showLimits) return;
    return updateSettings.mutateAsync({
      maxPhotoSizeMB: Number(photo),
      maxDocumentSizeMB: Number(document),
      actorRole: view,
    });
  };

  const onLogoSelected = async (file: File | null) => {
    if (!file || !settingsQuery.data || !showLogo) return;
    setLogoBusy(true);
    try {
      assertPhotoFile(file, settingsQuery.data.maxPhotoSizeMB);
      // Prefer a logo with a white background (no PDF transparency processing).
      const dataUrl = await fileToCompressedDataUrl(file, 1200, 400, 0.92, {
        background: "#ffffff",
        outputType: "image/jpeg",
      });
      setPendingLogo(dataUrl);
      setConfirmLogoOpen(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not prepare logo");
      resetLogoPicker();
    } finally {
      setLogoBusy(false);
    }
  };

  const confirmLogoUpload = async () => {
    if (!pendingLogo || !showLogo) return;
    setLogoBusy(true);
    try {
      await updateSettings.mutateAsync({
        campusLogoUrl: pendingLogo,
        actorRole: view,
      });
      setLogoPreview(pendingLogo);
      discardPendingLogo();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not upload logo");
    } finally {
      setLogoBusy(false);
    }
  };

  const clearLogo = async () => {
    if (!showLogo) return;
    setLogoBusy(true);
    try {
      setLogoPreview(null);
      await updateSettings.mutateAsync({
        campusLogoUrl: null,
        actorRole: view,
      });
    } finally {
      setLogoBusy(false);
    }
  };

  const onPolicySelected = (file: File | null) => {
    void policyGuard.run(async () => {
      if (!file || !settingsQuery.data || !showPolicy) return;
      setPolicyBusy(true);
      try {
        assertPdfFile(file, settingsQuery.data.maxDocumentSizeMB);
        const dataUrl = await readFileAsDataUrl(file);
        await updateSettings.mutateAsync({
          leavePolicyPdfUrl: dataUrl,
          leavePolicyFileName: file.name,
          actorRole: view,
        });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not upload leave policy");
      } finally {
        setPolicyBusy(false);
        if (policyInputRef.current) policyInputRef.current.value = "";
      }
    });
  };

  const clearPolicy = async () => {
    if (!showPolicy) return;
    setPolicyBusy(true);
    try {
      await updateSettings.mutateAsync({
        leavePolicyPdfUrl: null,
        leavePolicyFileName: null,
        actorRole: view,
      });
    } finally {
      setPolicyBusy(false);
    }
  };

  if (!showAnySection) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader eyebrow="Admin" title="Settings" />
        <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-8 text-center shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
          <p className="font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
            No settings available
          </p>
          <p className="mt-2 font-sans text-xs text-slate-500 dark:text-slate-400">
            Admin & Logistics does not have configurable settings yet.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <PageHeader eyebrow="Admin" title="Settings">
        {showLimits && (
          <WriteButton
            type="button"
            pending={updateSettings.isPending}
            disabled={settingsQuery.isLoading}
            onClick={() => saveLimits()}
            className="btn-primary h-9 rounded-lg px-4 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            {updateSettings.isPending ? "Saving…" : "Save limits"}
          </WriteButton>
        )}
      </PageHeader>

      {showRoleLimits && (view === "HR" || view === "DI") && (
        <RoleLimitsSettings actorView={view} />
      )}

      {showWorkingShifts && <WorkingShiftsSettings />}

      {showLeadTimes && (
        <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/75">
          <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Classrooms
          </h2>
          <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
            Add, edit, enable/disable rooms and built-in facilities from the Classrooms page.
          </p>
          <Link
            href="/classrooms"
            className="mt-3 inline-flex h-9 cursor-pointer items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
          >
            Open Classrooms
          </Link>
        </section>
      )}

      {showLeadTimes && (
        <BookingLeadTimesSettings
          actorView={view}
          generatorHours={settingsQuery.data?.generatorLeadTimeHours ?? 96}
          otherHours={settingsQuery.data?.otherFacilityLeadTimeHours ?? 2}
          classroomHours={settingsQuery.data?.classroomLeadTimeHours ?? 0}
          loading={settingsQuery.isLoading}
          loadError={settingsQuery.isError}
        />
      )}

      {showLeadTimes && <FacilityAssetLinksSettings actorView={view} />}

      {showLimits && (
        <div>
          <p className="mb-6 font-sans text-sm text-slate-500 dark:text-slate-400">
            These limits apply to profile photos, banners, CVs, and official letters. Values can be 0.5–10 MB.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
              <Label htmlFor="photo-limit" className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                Photo limit (MB)
              </Label>
              <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
                Profile photos and banners. JPG, PNG, or WEBP.
              </p>
              <Input
                id="photo-limit"
                className="mt-4"
                type="number"
                min={0.5}
                max={10}
                step={0.5}
                value={photo}
                onChange={(event) => setPhoto(event.target.value)}
              />
            </section>
            <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
              <Label htmlFor="doc-limit" className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                Document limit (MB)
              </Label>
              <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
                CVs, letters, and the leave policy PDF. PDF, DOC, or DOCX where applicable.
              </p>
              <Input
                id="doc-limit"
                className="mt-4"
                type="number"
                min={0.5}
                max={10}
                step={0.5}
                value={document}
                onChange={(event) => setDocument(event.target.value)}
              />
            </section>
          </div>
        </div>
      )}

      {showLogo && (
        <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Campus logo
              </h2>
              <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
                Wide logo for all PDF letterheads. Prefer a white background. JPG, PNG, or WEBP. DI only.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={logoInputRef}
                type="file"
                accept={PHOTO_ACCEPT}
                className="hidden"
                onChange={(event) => void onLogoSelected(event.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                disabled={logoBusy || updateSettings.isPending || confirmLogoOpen}
                onClick={() => logoInputRef.current?.click()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                {logoBusy && !confirmLogoOpen
                  ? "Preparing…"
                  : logoPreview
                    ? "Replace logo"
                    : "Upload logo"}
              </button>
              {logoPreview && (
                <WriteButton
                  type="button"
                  pending={logoBusy || updateSettings.isPending}
                  disabled={confirmLogoOpen}
                  onClick={() => clearLogo()}
                  className="btn-outline h-9 rounded-lg px-4 text-sm font-medium disabled:opacity-50 cursor-pointer"
                >
                  Remove
                </WriteButton>
              )}
            </div>
          </div>
          {logoPreview ? (
            <div className="mt-4 space-y-2">
              <p className="font-sans text-xs font-medium text-slate-600 dark:text-slate-300">
                Current logo
              </p>
              <div className="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-border dark:bg-white">
                <div className="flex h-14 max-w-[240px] items-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={logoPreview}
                    alt="Current SCOT Campus logo"
                    className="max-h-14 max-w-[240px] object-contain"
                  />
                </div>
              </div>
              <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                Appears on the white letterhead of every generated PDF at about this size.
              </p>
            </div>
          ) : (
            <p className="mt-2 font-sans text-xs text-slate-500 dark:text-slate-400">
              No logo uploaded yet.
            </p>
          )}
        </section>
      )}

      {showPolicy && (
        <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Leave policy PDF
              </h2>
              <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
                Upload a PDF that staff can download from the Attendance page. Max size follows the document limit.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={policyInputRef}
                type="file"
                accept={PDF_ACCEPT}
                className="hidden"
                onChange={(event) => void onPolicySelected(event.target.files?.[0] ?? null)}
              />
              <WriteButton
                type="button"
                pending={policyBusy || updateSettings.isPending}
                disabled={settingsQuery.isLoading}
                onClick={() => policyInputRef.current?.click()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                <Upload className="size-3.5" />
                {policyBusy ? "Uploading…" : hasPolicy ? "Replace PDF" : "Upload PDF"}
              </WriteButton>
              {hasPolicy && (
                <WriteButton
                  type="button"
                  pending={policyBusy || updateSettings.isPending}
                  onClick={() => clearPolicy()}
                  className="btn-outline inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-medium disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="size-3.5" />
                  Remove
                </WriteButton>
              )}
            </div>
          </div>
          {hasPolicy ? (
            <div className="mt-4 flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-border dark:bg-muted/30">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                <FileText className="size-4.5" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                  {policyName || "leave-policy.pdf"}
                </p>
                <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  Available as “Download Leave Policy” on Attendance.
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-2 font-sans text-xs text-slate-500 dark:text-slate-400">
              No leave policy PDF uploaded yet. The download button stays hidden on Attendance until one is uploaded.
            </p>
          )}
        </section>
      )}

      <AlertDialog
        open={confirmLogoOpen}
        onOpenChange={(next) => {
          if (!next && !logoBusy) discardPendingLogo();
        }}
      >
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-sans text-slate-900 dark:text-slate-100">
              Replace campus logo?
            </AlertDialogTitle>
            <AlertDialogDescription className="font-sans text-slate-500 dark:text-slate-400">
              This logo will appear on every generated PDF letterhead. Review the preview below before confirming.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {pendingLogo && (
            <div className="space-y-2">
              <p className="font-sans text-xs font-medium text-slate-600 dark:text-slate-300">
                New logo preview
              </p>
              <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-600">
                <div className="border-b border-[#f4b700] pb-3">
                  <div className="flex h-14 max-w-[240px] items-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={pendingLogo}
                      alt="New campus logo preview"
                      className="max-h-14 max-w-[240px] object-contain"
                    />
                  </div>
                </div>
                <p className="mt-2 font-sans text-[10px] text-slate-400">
                  Approximate letterhead size (~56px tall, up to ~240px wide)
                </p>
              </div>
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={logoBusy}
              onClick={discardPendingLogo}
              className="cursor-pointer"
            >
              Cancel
            </AlertDialogCancel>
            <WriteButton
              type="button"
              pending={logoBusy}
              disabled={!pendingLogo}
              onClick={() => confirmLogoUpload()}
              className="btn-primary inline-flex h-9 items-center justify-center rounded-md px-4 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {logoBusy ? "Uploading…" : "Confirm"}
            </WriteButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
