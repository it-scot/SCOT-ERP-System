"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/erp/AppShell";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  const [policy, setPolicy] = useState("");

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
