"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/erp/AppShell";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSettings, useUpdateSettings } from "@/hooks/use-settings";
import { isAdminDashboard } from "@/lib/dashboard-view";
import { DEFAULT_SETTINGS } from "@/lib/settings";

export function UploadSettings() {
  const router = useRouter();
  const { view, ready } = useDashboardView();
  const settingsQuery = useSettings();
  const updateSettings = useUpdateSettings();
  const [photo, setPhoto] = useState(String(DEFAULT_SETTINGS.maxPhotoSizeMB));
  const [document, setDocument] = useState(String(DEFAULT_SETTINGS.maxDocumentSizeMB));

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
  }, [settingsQuery.data]);

  if (!ready || !isAdminDashboard(view)) {
    return null;
  }

  const save = () => {
    const maxPhotoSizeMB = Number(photo);
    const maxDocumentSizeMB = Number(document);
    void updateSettings.mutateAsync({
      maxPhotoSizeMB,
      maxDocumentSizeMB,
      actorRole: view,
    });
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Admin" title="Upload settings">
        <button
          type="button"
          disabled={updateSettings.isPending || settingsQuery.isLoading}
          onClick={save}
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
  );
}
