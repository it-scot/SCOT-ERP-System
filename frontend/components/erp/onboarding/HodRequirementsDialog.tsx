"use client";

import { AlertTriangle, Check, Laptop, Package, Plus, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  HOD_ADMIN_PRESET_ITEMS,
  HOD_IT_PRESET_ITEMS,
  type OnboardingCandidate,
} from "@/lib/onboarding";
import { cn } from "@/lib/utils";

export function HodRequirementsDialog({
  open,
  onOpenChange,
  kind,
  candidate,
  pending,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: "it" | "admin";
  candidate: OnboardingCandidate | null;
  pending: boolean;
  onSubmit: (items: string[]) => Promise<void>;
}) {
  const presets = kind === "it" ? HOD_IT_PRESET_ITEMS : HOD_ADMIN_PRESET_ITEMS;
  const [selected, setSelected] = useState<string[]>([]);
  const [customItems, setCustomItems] = useState<string[]>([]);
  const [draft, setDraft] = useState("");

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setSelected([]);
      setCustomItems([]);
      setDraft("");
    }
    onOpenChange(next);
  };

  const toggleItem = (item: string) => {
    setSelected((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  };

  const addCustom = () => {
    const cleaned = draft.trim();
    if (!cleaned) return;
    const allKnown = [...presets, ...customItems];
    const existing = allKnown.find(
      (x) => x.toLowerCase() === cleaned.toLowerCase(),
    );
    if (existing) {
      if (!selected.includes(existing)) {
        setSelected((prev) => [...prev, existing]);
      }
      setDraft("");
      return;
    }
    setCustomItems((prev) => [...prev, cleaned]);
    setSelected((prev) => [...prev, cleaned]);
    setDraft("");
  };

  const removeCustom = (item: string) => {
    setCustomItems((prev) => prev.filter((x) => x !== item));
    setSelected((prev) => prev.filter((x) => x !== item));
  };

  const isLate =
    kind === "it" ? Boolean(candidate?.hodItLate) : Boolean(candidate?.hodAdminLate);

  const handleConfirmSubmit = async () => {
    if (selected.length === 0) {
      toast.error(
        `Select or add at least one ${kind === "it" ? "IT asset / software" : "Admin item"}`,
      );
      return;
    }
    try {
      await onSubmit(selected);
      setSelected([]);
      setCustomItems([]);
      setDraft("");
    } catch {
      // toast handled by mutation onError
    }
  };

  const Icon = kind === "it" ? Laptop : Package;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Icon className="size-4 text-steel dark:text-primary" />
            {kind === "it"
              ? "Required IT Assets & Software"
              : "Required Admin Items"}
          </DialogTitle>
          <DialogDescription>
            {candidate
              ? `Select all ${kind === "it" ? "IT assets & software" : "Admin items"} required for ${candidate.displayName} (${candidate.designation ?? "New Joiner"} · Joining ${candidate.joiningDate}).`
              : "Select required items."}
          </DialogDescription>
        </DialogHeader>

        {isLate && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              You are late to submit required items. Your required items for that
              employee cannot be guaranteed — however, please submit.
            </span>
          </div>
        )}

        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Standard items (select multiple)
            </Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {presets.map((item) => {
                const checked = selected.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleItem(item)}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all",
                      checked
                        ? "border-navy bg-navy/8 text-slate-900 ring-1 ring-navy/25 dark:border-gold dark:bg-gold/15 dark:text-slate-100 dark:ring-gold/30"
                        : "border-slate-200/80 bg-white text-slate-700 hover:bg-muted/60 dark:border-border dark:bg-card dark:text-slate-200",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-4 shrink-0 place-items-center rounded border transition-colors",
                        checked
                          ? "border-navy bg-navy text-white dark:border-gold dark:bg-gold dark:text-navy"
                          : "border-slate-300 bg-white dark:border-slate-600 dark:bg-card",
                      )}
                    >
                      {checked && <Check className="size-3" />}
                    </span>
                    <span className="min-w-0 flex-1">{item}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="hod-custom-item" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {kind === "it"
                ? "Add other IT asset or software manually"
                : "Add other Admin item manually"}
            </Label>
            <div className="flex gap-2">
              <Input
                id="hod-custom-item"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustom();
                  }
                }}
                placeholder={
                  kind === "it"
                    ? "e.g. AutoCAD license, Adobe CC, USB-C Hub"
                    : "e.g. Staff Locker Key, Whiteboard, Access Card"
                }
                className="h-9 flex-1 text-xs"
              />
              <button
                type="button"
                onClick={addCustom}
                className="btn-outline inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-3 text-xs font-semibold"
              >
                <Plus className="size-3.5" />
                Add
              </button>
            </div>

            {customItems.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {customItems.map((item) => {
                  const checked = selected.includes(item);
                  return (
                    <div
                      key={item}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-muted/40 px-3 py-2 text-xs dark:border-border"
                    >
                      <button
                        type="button"
                        onClick={() => toggleItem(item)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left font-medium text-slate-800 dark:text-slate-100"
                      >
                        <span
                          className={cn(
                            "grid size-4 shrink-0 place-items-center rounded border",
                            checked
                              ? "border-navy bg-navy text-white dark:border-gold dark:bg-gold dark:text-navy"
                              : "border-slate-300 bg-white dark:border-slate-600 dark:bg-card",
                          )}
                        >
                          {checked && <Check className="size-3" />}
                        </span>
                        <span className="truncate">{item}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCustom(item)}
                        aria-label={`Remove ${item}`}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-muted/30 p-3 dark:border-border">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Review selected items ({selected.length})
            </p>
            {selected.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">
                No items selected yet. Tick one or more items above.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selected.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 rounded-full bg-navy/10 px-2.5 py-1 text-[11px] font-medium text-navy dark:bg-gold/20 dark:text-gold"
                  >
                    {item}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <button
            type="button"
            onClick={() => handleOpenChange(false)}
            className="btn-outline h-10 cursor-pointer rounded-lg px-4 text-sm"
          >
            Cancel
          </button>
          <WriteButton
            type="button"
            pending={pending}
            disabled={selected.length === 0}
            onClick={handleConfirmSubmit}
            className="btn-primary h-10 rounded-lg px-4 text-sm font-semibold"
          >
            {kind === "it" ? "Submit Required IT Assets" : "Submit Required Admin Items"}
          </WriteButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
