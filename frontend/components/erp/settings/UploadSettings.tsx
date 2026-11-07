"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSettings, useUpdateSettings } from "@/hooks/use-settings";
import { isAdminDashboard } from "@/lib/dashboard-view";
import { assertPhotoFile, PHOTO_ACCEPT } from "@/lib/files";
import { fileToCompressedDataUrl } from "@/lib/profile";
import { DEFAULT_SETTINGS } from "@/lib/settings";

export function UploadSettings() {
  const router = useRouter();
  const { view, ready } = useDashboardView();
  const settingsQuery = useSettings();
  const updateSettings = useUpdateSettings();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState(String(DEFAULT_SETTINGS.maxPhotoSizeMB));
  const [document, setDocument] = useState(String(DEFAULT_SETTINGS.maxDocumentSizeMB));
  const [policy, setPolicy] = useState("");
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);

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
    setPolicy(settingsQuery.data.leavePolicyText ?? "");
    setLogoPreview(settingsQuery.data.campusLogoUrl ?? null);
  }, [settingsQuery.data]);

  if (!ready || !isAdminDashboard(view)) {
    return null;
  }

  const saveLimits = () => {
    void updateSettings.mutateAsync({
      maxPhotoSizeMB: Number(photo),
      maxDocumentSizeMB: Number(document),
      actorRole: view,
    });
  };

  const savePolicy = () => {
    void updateSettings.mutateAsync({
      leavePolicyText: policy,
      actorRole: view,
    });
  };

  const onLogoSelected = async (file: File | null) => {
    if (!file || !settingsQuery.data) return;
    setLogoBusy(true);
    try {
      assertPhotoFile(file, settingsQuery.data.maxPhotoSizeMB);
      const dataUrl = await fileToCompressedDataUrl(file, 640, 640, 0.85);
      setLogoPreview(dataUrl);
      await updateSettings.mutateAsync({
        campusLogoUrl: dataUrl,
        actorRole: view,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not upload logo");
    } finally {
      setLogoBusy(false);
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  };

  const clearLogo = async () => {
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

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div>
        <PageHeader eyebrow="Admin" title="Settings">
          <button
            type="button"
            disabled={updateSettings.isPending || settingsQuery.isLoading}
            onClick={saveLimits}
            className="h-9 rounded-lg bg-[#071b3c] px-4 text-sm font-medium text-white transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 dark:bg-primary"
          >
            {updateSettings.isPending ? "Saving…" : "Save limits"}
          </button>
        </PageHeader>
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
              CVs and official letters. PDF, DOC, or DOCX.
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

      <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Campus logo
            </h2>
            <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
              Used on Asset Handover, Return, and Clearance PDF letterheads. JPG, PNG, or WEBP.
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
              disabled={logoBusy || updateSettings.isPending}
              onClick={() => logoInputRef.current?.click()}
              className="h-9 rounded-lg bg-[#071b3c] px-4 text-sm font-medium text-white transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 dark:bg-primary"
            >
              {logoBusy ? "Uploading…" : logoPreview ? "Replace logo" : "Upload logo"}
            </button>
            {logoPreview && (
              <button
                type="button"
                disabled={logoBusy || updateSettings.isPending}
                onClick={() => void clearLogo()}
                className="h-9 rounded-lg border border-slate-200 bg-card px-4 text-sm font-medium hover:bg-muted disabled:opacity-50 dark:border-border"
              >
                Remove
              </button>
            )}
          </div>
        </div>
        {logoPreview ? (
          <div className="mt-4 flex items-center gap-4 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-border dark:bg-muted/30">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoPreview}
              alt="SCOT Campus logo"
              className="h-16 w-16 rounded-lg border border-slate-200 object-contain bg-white dark:border-border"
            />
            <p className="font-sans text-xs text-slate-500">
              This logo appears in the navy letterhead of asset documents.
            </p>
          </div>
        ) : (
          <p className="mt-2 font-sans text-xs text-slate-500">No logo uploaded yet.</p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Leave policy
            </h2>
            <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
              Employees read this text on My Attendance. Save to publish immediately.
            </p>
          </div>
          <button
            type="button"
            disabled={updateSettings.isPending || settingsQuery.isLoading}
            onClick={savePolicy}
            className="h-9 rounded-lg bg-[#071b3c] px-4 text-sm font-medium text-white transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 dark:bg-primary"
          >
            {updateSettings.isPending ? "Saving…" : "Save policy"}
          </button>
        </div>
        <Textarea
          value={policy}
          onChange={(event) => setPolicy(event.target.value)}
          className="min-h-[320px] font-sans text-sm"
          placeholder="Campus leave policy…"
        />
      </section>
    </div>
  );
}
