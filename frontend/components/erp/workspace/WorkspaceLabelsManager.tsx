"use client";

import { Check, Loader2, Pencil, Plus, Sparkles, Tag, Trash2, X } from "lucide-react";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  WORKSPACE_LABEL_COLORS,
  type WorkspaceLabel,
} from "@/lib/workspace";

export function WorkspaceLabelsManager({
  open,
  onOpenChange,
  labels,
  onCreate,
  onUpdate,
  onDelete,
  onSeedStarters,
  busy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  labels: WorkspaceLabel[];
  onCreate: (payload: { name: string; color: string }) => Promise<unknown>;
  onUpdate: (payload: { id: string; name?: string; color?: string }) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
  onSeedStarters: () => Promise<unknown>;
  busy: boolean;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(WORKSPACE_LABEL_COLORS[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState<string>(WORKSPACE_LABEL_COLORS[0]);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return;
    try {
      await onCreate({ name: name.trim(), color });
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create label.");
    }
  };

  const handleSaveEdit = async (id: string) => {
    setError(null);
    if (!editName.trim()) return;
    try {
      await onUpdate({ id, name: editName.trim(), color: editColor });
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update label.");
    }
  };

  const handleSeedStarters = async () => {
    setError(null);
    try {
      await onSeedStarters();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not add starter labels.",
      );
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await onDelete(id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete label.",
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg dark:border-slate-700 dark:bg-slate-900">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Tag className="size-4 text-blue-600" />
            Manage Workspace Labels
          </DialogTitle>
          <DialogDescription>
            Labels and colours are stored privately in SCOT ERP to organize your Google Sheets and Docs without modifying your Google Drive folders or permissions.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCreate} className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="New label name (e.g. Academic, Finance...)"
              maxLength={40}
              className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={busy || !name.trim()}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
              Add
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500">Colour:</span>
            {WORKSPACE_LABEL_COLORS.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={`Select colour ${swatch}`}
                onClick={() => setColor(swatch)}
                className="grid size-6 cursor-pointer place-items-center rounded-full transition-transform hover:scale-110"
                style={{ backgroundColor: swatch }}
              >
                {color === swatch && <Check className="size-3.5 text-white" />}
              </button>
            ))}
          </div>
        </form>

        {error && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between pt-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Your Labels ({labels.length})
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSeedStarters()}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50 dark:text-blue-300 dark:hover:bg-blue-950/50"
          >
            <Sparkles className="size-3.5" />
            Add Starter Labels
          </button>
        </div>

        <div className="custom-scrollbar max-h-64 space-y-2 overflow-y-auto pr-1">
          {labels.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-700">
              No custom labels yet. Create one above or click{" "}
              <span className="font-semibold text-blue-600">Add Starter Labels</span>{" "}
              for Academic, Administration, Finance, Research, and more.
            </div>
          ) : (
            labels.map((label) => {
              const isEditing = editingId === label.id;
              const handleSeedStarters = async () => {
    setError(null);
    try {
      await onSeedStarters();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not add starter labels.",
      );
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await onDelete(id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete label.",
      );
    }
  };

  return (
                <div
                  key={label.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  {isEditing ? (
                    <div className="flex flex-1 flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          maxLength={40}
                          className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          aria-label="Save label"
                          onClick={() => void handleSaveEdit(label.id)}
                          className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                          <Check className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Cancel label edit"
                          onClick={() => setEditingId(null)}
                          className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {WORKSPACE_LABEL_COLORS.map((swatch) => (
                          <button
                            key={swatch}
                            type="button"
                            aria-label={`Select edit colour ${swatch}`}
                            onClick={() => setEditColor(swatch)}
                            className="grid size-5 cursor-pointer place-items-center rounded-full"
                            style={{ backgroundColor: swatch }}
                          >
                            {editColor === swatch && (
                              <Check className="size-3 text-white" />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="size-3 shrink-0 rounded-full"
                          style={{ backgroundColor: label.color }}
                        />
                        <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                          {label.name}
                        </span>
                        {typeof label.resourceCount === "number" && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                            {label.resourceCount}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Edit ${label.name}`}
                          onClick={() => {
                            setEditingId(label.id);
                            setEditName(label.name);
                            setEditColor(label.color);
                          }}
                          className="grid size-8 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${label.name}`}
                          onClick={() => void handleDelete(label.id)}
                          className="grid size-8 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
