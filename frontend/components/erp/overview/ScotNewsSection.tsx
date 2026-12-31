"use client";

import { ExternalLink, Newspaper, Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useSettings } from "@/hooks/use-settings";
import {
  useCampusNews,
  useCreateCampusNews,
  useDeleteCampusNews,
  useUpdateCampusNews,
} from "@/hooks/use-news";
import { colomboDateKey } from "@/lib/bookings";
import { assertPhotoFile, PHOTO_ACCEPT, readFileAsDataUrl } from "@/lib/files";
import {
  isMarketingHod,
  newsBadge,
  newsCardClass,
  newsIsEnded,
  newsPublisherDepartment,
  type CampusNewsItem,
} from "@/lib/news";
import { isSystemAdminRole } from "@/lib/system-admins";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 6;

type FormState = {
  title: string;
  description: string;
  imageUrl: string;
  imageFileName: string;
  externalUrl: string;
  publishedAt: string;
  endsAt: string;
};

const emptyForm = (): FormState => ({
  title: "",
  description: "",
  imageUrl: "",
  imageFileName: "",
  externalUrl: "",
  publishedAt: colomboDateKey(),
  endsAt: "",
});

export function ScotNewsSection() {
  const actor = useDashboardActor();
  const settingsQuery = useSettings();
  const canPublish = Boolean(
    actor.user &&
      (isSystemAdminRole(actor.user.role) || isMarketingHod(actor.user)),
  );
  const [page, setPage] = useState(1);
  const query = useCampusNews(page, PAGE_SIZE);
  const createNews = useCreateCampusNews();
  const updateNews = useUpdateCampusNews();
  const deleteNews = useDeleteCampusNews();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<CampusNewsItem | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const lastSubmit = useRef(0);
  const today = colomboDateKey();

  const items = query.data?.items ?? [];
  const totalPages = query.data?.totalPages ?? 1;

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setPreviewOpen(false);
    setEditorOpen(true);
  };

  const openEdit = (item: CampusNewsItem) => {
    setEditing(item);
    setForm({
      title: item.title,
      description: item.description,
      imageUrl: item.imageUrl ?? "",
      imageFileName: item.imageFileName ?? "",
      externalUrl: item.externalUrl ?? "",
      publishedAt: item.publishedAt,
      endsAt: item.endsAt ?? "",
    });
    setPreviewOpen(false);
    setEditorOpen(true);
  };

  const onPickImage = async (file: File | undefined) => {
    if (!file) return;
    try {
      assertPhotoFile(file, settingsQuery.data?.maxPhotoSizeMB ?? 2);
      const imageUrl = await readFileAsDataUrl(file);
      setForm((current) => ({
        ...current,
        imageUrl,
        imageFileName: file.name,
      }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read the image");
    }
  };

  const validateForm = () => {
    if (form.title.trim().length < 3) {
      toast.error("Add a title");
      return false;
    }
    if (form.description.trim().length < 8) {
      toast.error("Add a short description");
      return false;
    }
    if (!form.imageUrl) {
      toast.error("Add an image or banner");
      return false;
    }
    if (form.endsAt && form.endsAt < form.publishedAt) {
      toast.error("End date must be on or after the publication date");
      return false;
    }
    const trimmedUrl = form.externalUrl.trim();
    if (trimmedUrl && !/^https?:\/\/[^\s]+$/i.test(trimmedUrl)) {
      toast.error("External link must start with https:// or http://");
      return false;
    }
    return true;
  };

  const openPreview = () => {
    if (!validateForm()) return;
    setPreviewOpen(true);
  };

  const submit = async () => {
    if (!actor.user) return;
    const now = Date.now();
    if (now - lastSubmit.current < 300) {
      toast.message("Please wait");
      return;
    }
    lastSubmit.current = now;
    if (!validateForm()) return;
    setBusy(true);
    try {
      const payload = {
        actorUserId: actor.user.id,
        actorRole: actor.user.role,
        title: form.title.trim(),
        description: form.description.trim(),
        imageUrl: form.imageUrl,
        imageFileName: form.imageFileName || "banner.jpg",
        externalUrl: form.externalUrl.trim() || undefined,
        publishedAt: form.publishedAt,
        endsAt: form.endsAt.trim() || null,
      };
      if (editing) {
        await updateNews.mutateAsync({ id: editing.id, payload });
      } else {
        await createNews.mutateAsync(payload);
        setPage(1);
      }
      setPreviewOpen(false);
      setEditorOpen(false);
    } catch {
      // Mutation hooks already toast the error.
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item: CampusNewsItem) => {
    if (!actor.user) return;
    try {
      await deleteNews.mutateAsync({
        id: item.id,
        actorUserId: actor.user.id,
        actorRole: actor.user.role,
      });
    } catch {
      // Mutation hooks already toast the error.
    }
  };

  const publisherHint = useMemo(() => {
    if (!canPublish) {
      return "Announcements from HR, Digital Infrastructure, Admin, and Marketing HOD.";
    }
    return "You can publish campus news for every dashboard.";
  }, [canPublish]);

  return (
    <section className="mt-8 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md dark:border-slate-700/80 dark:bg-slate-900/80 sm:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            <Newspaper className="size-4 text-steel dark:text-gold" />
            SCOT News
          </h2>
          <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">{publisherHint}</p>
        </div>
        {canPublish ? (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-navy px-3 py-1.5 font-sans text-xs font-medium text-white transition hover:scale-[1.02] active:scale-[0.98] dark:bg-gold dark:text-navy"
          >
            <Plus className="size-3.5" />
            Publish news
          </button>
        ) : null}
      </div>

      {query.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-56 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : query.isError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          Could not load SCOT News.{" "}
          <button type="button" className="font-medium underline" onClick={() => void query.refetch()}>
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center font-sans text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No campus news yet.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => {
            const ended = newsIsEnded(item.endsAt, today);
            const badge = ended ? null : newsBadge(item);
            return (
              <article
                key={item.id}
                className={cn(
                  "overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition-all duration-300 hover:shadow-md dark:border-slate-700 dark:bg-slate-950/60",
                  newsCardClass(item, today),
                )}
              >
                <div className="relative h-36 bg-navy/10 dark:bg-slate-800">
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.imageUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                  {badge ? (
                    <span
                      className={cn(
                        "absolute left-3 top-3 rounded-full border px-3 py-1 text-xs font-medium",
                        badge === "NEW"
                          ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-200"
                          : "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/70 dark:text-blue-200",
                      )}
                    >
                      {badge}
                    </span>
                  ) : null}
                </div>
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {item.title}
                    </h3>
                    {canPublish &&
                    (item.createdById === actor.user?.id ||
                      item.publisherRole === actor.user?.role) ? (
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          aria-label={`Edit ${item.title}`}
                          onClick={() => openEdit(item)}
                          className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${item.title}`}
                          onClick={() => void remove(item)}
                          className="rounded-md p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                  <p className="line-clamp-3 font-sans text-sm text-slate-700 dark:text-slate-300">
                    {item.description}
                  </p>
                  <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                    {item.department} · {item.publishedAt}
                    {item.endsAt
                      ? ended
                        ? ` · ended ${item.endsAt}`
                        : ` · until ${item.endsAt}`
                      : ""}
                  </p>
                  {item.externalUrl && /^https?:\/\/[^\s]+$/i.test(item.externalUrl.trim()) ? (
                    <a
                      href={item.externalUrl.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-sans text-xs font-medium text-steel hover:underline dark:text-primary"
                    >
                      Read more
                      <ExternalLink className="size-3" />
                    </a>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-between font-sans text-xs text-slate-500">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            className="rounded-lg border px-3 py-1.5 disabled:opacity-40 dark:border-slate-700"
          >
            Previous
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((value) => value + 1)}
            className="rounded-lg border px-3 py-1.5 disabled:opacity-40 dark:border-slate-700"
          >
            Next
          </button>
        </div>
      ) : null}

      <Dialog
        open={editorOpen}
        onOpenChange={(open) => {
          setEditorOpen(open);
          if (!open) setPreviewOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {previewOpen
                ? "Preview news"
                : editing
                  ? "Update news"
                  : "Publish news"}
            </DialogTitle>
            <DialogDescription>
              {previewOpen
                ? "This is how the news card will look after it is published."
                : "Title, short description, banner, optional link, publication date, and optional end date."}
            </DialogDescription>
          </DialogHeader>
          {previewOpen ? (
            <div className="max-h-[60dvh] overflow-y-auto pr-1">
              <article className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-950/60">
                <div className="relative h-36 bg-navy/10 dark:bg-slate-800">
                  {form.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={form.imageUrl} alt="" className="h-full w-full object-cover" />
                  ) : null}
                  <span className="absolute left-3 top-3 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-200">
                    {editing ? "UPDATED" : "NEW"}
                  </span>
                </div>
                <div className="space-y-2 p-4">
                  <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    {form.title.trim()}
                  </h3>
                  <p className="font-sans text-sm text-slate-700 dark:text-slate-300">
                    {form.description.trim()}
                  </p>
                  <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                    {editing?.department ??
                      newsPublisherDepartment(actor.user?.role, actor.user?.department?.name)}{" "}
                    · {form.publishedAt}
                    {form.endsAt ? ` · until ${form.endsAt}` : ""}
                  </p>
                  {form.externalUrl.trim() ? (
                    <span className="inline-flex items-center gap-1 font-sans text-xs font-medium text-steel dark:text-primary">
                      Read more
                      <ExternalLink className="size-3" />
                    </span>
                  ) : null}
                </div>
              </article>
            </div>
          ) : (
          <div className="grid max-h-[60dvh] gap-3 overflow-y-auto pr-1">
            <label className="grid gap-1 font-sans text-xs text-slate-500">
              Title
              <input
                value={form.title}
                onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="grid gap-1 font-sans text-xs text-slate-500">
              Short description
              <textarea
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({ ...current, description: event.target.value }))
                }
                rows={4}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="grid gap-1 font-sans text-xs text-slate-500">
              Image or banner
              <input
                type="file"
                accept={PHOTO_ACCEPT}
                onChange={(event) => void onPickImage(event.target.files?.[0])}
                className="text-xs"
              />
            </label>
            {form.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.imageUrl} alt="" className="h-28 w-full rounded-xl object-cover" />
            ) : null}
            <label className="grid gap-1 font-sans text-xs text-slate-500">
              External link (optional)
              <input
                value={form.externalUrl}
                onChange={(event) =>
                  setForm((current) => ({ ...current, externalUrl: event.target.value }))
                }
                placeholder="https://"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="grid gap-1 font-sans text-xs text-slate-500">
              Publication date
              <input
                type="date"
                value={form.publishedAt}
                onChange={(event) =>
                  setForm((current) => ({ ...current, publishedAt: event.target.value }))
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="grid gap-1 font-sans text-xs text-slate-500">
              End date (optional)
              <input
                type="date"
                min={form.publishedAt}
                value={form.endsAt}
                onChange={(event) =>
                  setForm((current) => ({ ...current, endsAt: event.target.value }))
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
          </div>
          )}
          <DialogFooter>
            {previewOpen ? (
              <>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="rounded-xl border px-4 py-2 text-sm dark:border-slate-700"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void submit()}
                  className="rounded-xl bg-navy px-4 py-2 text-sm font-medium text-white disabled:opacity-60 dark:bg-gold dark:text-navy"
                >
                  {busy ? "Saving…" : editing ? "Save changes" : "Publish"}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="rounded-xl border px-4 py-2 text-sm dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={openPreview}
                  className="rounded-xl bg-navy px-4 py-2 text-sm font-medium text-white dark:bg-gold dark:text-navy"
                >
                  Preview
                </button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
