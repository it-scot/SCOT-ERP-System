"use client";

import { MessageSquare } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { useAutoReadNotifications } from "@/hooks/use-notifications";
import {
  assetKeys,
  useAddProcurementComment,
  useProcurementComments,
} from "@/hooks/use-assets";
import { formatAssetDateTime, type ProcurementComment } from "@/lib/assets";
import { formatStaffCardName } from "@/lib/users";
import type { Role } from "@/lib/users";
import { cn } from "@/lib/utils";

export function ProcurementComments({
  requestId,
  actorUserId,
  actorRole,
  defaultOpen,
  initialComments,
}: {
  requestId: string;
  actorUserId: string;
  actorRole: Role;
  defaultOpen?: boolean;
  /** Shared thread from the procurement list payload (same for DI and Admin). */
  initialComments?: ProcurementComment[];
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(Boolean(defaultOpen));
  const [message, setMessage] = useState("");
  useAutoReadNotifications(
    actorUserId,
    open ? { procurementRequestId: requestId } : null,
  );
  // Only poll comments while expanded; collapsed cards display embedded initialComments from the parent list.
  const commentsQuery = useProcurementComments(requestId, { enabled: open });
  const addComment = useAddProcurementComment();
  const embedded = Array.isArray(initialComments) ? initialComments : [];
  const fetched = Array.isArray(commentsQuery.data) ? commentsQuery.data : [];
  const comments = [...(fetched.length >= embedded.length ? fetched : embedded)].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);

  // Keep the comments query in sync with the shared procurement list poll.
  useEffect(() => {
    if (!Array.isArray(initialComments) || initialComments.length === 0) return;
    queryClient.setQueryData(
      assetKeys.comments(requestId),
      (current: ProcurementComment[] | undefined) => {
        const list = Array.isArray(current) ? current : [];
        if (list.length >= initialComments.length) return list;
        return initialComments;
      },
    );
  }, [initialComments, queryClient, requestId]);

  const submit = async () => {
    const trimmed = message.trim();
    if (!trimmed) {
      toast.error("Enter a short comment");
      return;
    }
    try {
      await addComment.mutateAsync({
        requestId,
        message: trimmed,
        actorUserId,
        actorRole,
      });
      setMessage("");
      setOpen(true);
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/80 dark:border-border dark:bg-muted/20">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
      >
        <span className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-slate-700 dark:text-slate-200">
          <MessageSquare className="size-3.5" />
          Notes
          {(commentsQuery.isSuccess || comments.length > 0) && (
            <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
              {comments.length}
            </span>
          )}
        </span>
        <span className="text-[11px] text-slate-500">{open ? "Hide" : "Show"}</span>
      </button>

      {open && (
        <div className="border-t border-slate-200/80 px-3 py-3 dark:border-border">
          {commentsQuery.isLoading ? (
            <div className="space-y-2">
              <div className="h-10 animate-pulse rounded-lg bg-muted" />
              <div className="h-10 animate-pulse rounded-lg bg-muted" />
            </div>
          ) : commentsQuery.isError ? (
            <p className="font-sans text-xs text-rose-600 dark:text-rose-400">
              Could not load notes. Try again shortly.
            </p>
          ) : comments.length === 0 ? (
            <p className="font-sans text-xs text-slate-500">No notes yet. Add a short comment for the other team.</p>
          ) : (
            <ul className="max-h-48 space-y-2 overflow-y-auto">
              {comments.map((comment) => (
                <li
                  key={comment.id}
                  className={cn(
                    "rounded-lg border px-3 py-2",
                    comment.authorId === actorUserId
                      ? "border-steel/30 bg-white dark:border-primary/30 dark:bg-card"
                      : "border-slate-200/80 bg-white/80 dark:border-border dark:bg-card/70",
                  )}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-sans text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {formatStaffCardName(comment.author)}
                    </p>
                    <p className="font-sans text-[10px] text-slate-400">
                      {formatAssetDateTime(comment.createdAt)}
                    </p>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap font-sans text-xs text-slate-600 dark:text-slate-300">
                    {comment.message}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <textarea
              rows={2}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Add a short note for DI or Admin…"
              maxLength={2000}
              className="min-h-[2.5rem] w-full flex-1 rounded-lg border border-input bg-card px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
            />
            <WriteButton
              type="button"
              pending={addComment.isPending}
              onClick={() => submit()}
              className="btn-primary h-9 shrink-0 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 sm:self-end cursor-pointer"
            >
              {addComment.isPending ? "Posting…" : "Post note"}
            </WriteButton>
          </div>
        </div>
      )}
    </div>
  );
}
