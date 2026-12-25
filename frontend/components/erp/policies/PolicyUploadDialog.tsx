"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { WriteButton } from "@/components/erp/WriteButton";
import { modalSheetFooterClass } from "@/lib/modal-sheet";
import { cn } from "@/lib/utils";
import {
  useCreatePolicyType,
  usePolicyTypes,
  useUploadPolicy,
} from "@/hooks/use-policies";
import { useSettings } from "@/hooks/use-settings";
import { assertPdfFile, readFileAsDataUrl } from "@/lib/files";
import type { Role } from "@/lib/users";

export function PolicyUploadDialog({
  open,
  onClose,
  actorUserId,
  actorRole,
}: {
  open: boolean;
  onClose: () => void;
  actorUserId: string;
  actorRole: Role;
}) {
  const typesQuery = usePolicyTypes();
  const settingsQuery = useSettings();
  const upload = useUploadPolicy();
  const createType = useCreatePolicyType();
  const [typeId, setTypeId] = useState("");
  const [newTypeName, setNewTypeName] = useState("");
  const [addingType, setAddingType] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileUrl, setFileUrl] = useState("");

  useEffect(() => {
    if (!open) return;
    setTypeId("");
    setNewTypeName("");
    setAddingType(false);
    setTitle("");
    setDescription("");
    setFileName("");
    setFileUrl("");
  }, [open]);

  useEffect(() => {
    if (!open || typeId || !typesQuery.data?.length) return;
    const attendance = typesQuery.data.find(
      (type) => type.name.toLowerCase() === "attendance",
    );
    setTypeId(attendance?.id ?? typesQuery.data[0]!.id);
  }, [open, typeId, typesQuery.data]);

  const maxMb = settingsQuery.data?.maxDocumentSizeMB ?? 5;

  const onFile = async (file: File | null) => {
    if (!file) return;
    try {
      assertPdfFile(file, maxMb);
      const url = await readFileAsDataUrl(file);
      setFileUrl(url);
      setFileName(file.name);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Invalid PDF");
    }
  };

  const submit = async () => {
    if (!title.trim()) {
      toast.error("Title is required");
      return;
    }
    if (!fileUrl || !fileName) {
      toast.error("Upload a PDF document");
      return;
    }
    if (!typeId && !newTypeName.trim()) {
      toast.error("Select or create a policy type");
      return;
    }

    await upload.mutateAsync({
      actorUserId,
      actorRole,
      typeId: typeId || undefined,
      typeName: !typeId ? newTypeName.trim() : undefined,
      title: title.trim(),
      description: description.trim() || undefined,
      fileUrl,
      fileName,
    });
    onClose();
  };

  const addType = async () => {
    const name = newTypeName.trim();
    if (name.length < 2) {
      toast.error("Type name is too short");
      return;
    }
    const created = await createType.mutateAsync({
      name,
      actorUserId,
      actorRole,
    });
    setTypeId(created.id);
    setNewTypeName("");
    setAddingType(false);
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            role="dialog"
            aria-labelledby="upload-policy-title"
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
          >
            <MobileSheetHandle />
            <div className="flex shrink-0 items-start justify-between gap-3 px-4 pt-1 sm:px-5 sm:pt-4">
              <div>
                <h2
                  id="upload-policy-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  Upload policy
                </h2>
                <p className="mt-1 font-sans text-xs text-slate-500">
                  PDF only. If an approved policy of this type exists, this becomes an amendment.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="grid size-8 place-items-center rounded-lg hover:bg-muted"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="custom-scrollbar mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto px-4 sm:px-5">
              <label className="block">
                <span className="font-sans text-xs font-medium text-slate-600 dark:text-slate-300">
                  Policy type
                </span>
                <div className="mt-1 flex gap-2">
                  <select
                    value={typeId}
                    onChange={(event) => setTypeId(event.target.value)}
                    className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="">Select type</option>
                    {(typesQuery.data ?? []).map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setAddingType((value) => !value)}
                    className="btn-outline shrink-0 rounded-xl px-3 py-2 text-sm"
                    title="Add type"
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              </label>

              {addingType && (
                <div className="flex gap-2">
                  <input
                    value={newTypeName}
                    onChange={(event) => setNewTypeName(event.target.value)}
                    placeholder="e.g. IT Policy, General Policy"
                    className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                  <WriteButton
                    type="button"
                    pending={createType.isPending}
                    onClick={() => addType()}
                    className="btn-primary shrink-0 rounded-xl px-3 py-2 text-sm"
                  >
                    Add
                  </WriteButton>
                </div>
              )}

              <label className="block">
                <span className="font-sans text-xs font-medium text-slate-600 dark:text-slate-300">
                  Title
                </span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                  placeholder="Attendance Policy 2026"
                />
              </label>

              <label className="block">
                <span className="font-sans text-xs font-medium text-slate-600 dark:text-slate-300">
                  Description (optional)
                </span>
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={3}
                  className="mt-1 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </label>

              <label className="block">
                <span className="font-sans text-xs font-medium text-slate-600 dark:text-slate-300">
                  PDF document
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(event) => void onFile(event.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-navy file:px-3 file:py-2 file:text-sm file:font-medium file:text-navy-foreground dark:text-slate-300"
                />
                {fileName && (
                  <p className="mt-1 font-sans text-xs text-emerald-700 dark:text-emerald-400">
                    Selected: {fileName}
                  </p>
                )}
              </label>
            </div>

            <div className={cn(modalSheetFooterClass, "mt-3")}>
              <button type="button" onClick={onClose} className="btn-ghost px-3 text-sm">
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={upload.isPending}
                onClick={() => submit()}
                className="btn-primary px-4 text-sm disabled:opacity-60"
              >
                {upload.isPending ? "Uploading…" : "Upload for approval"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
