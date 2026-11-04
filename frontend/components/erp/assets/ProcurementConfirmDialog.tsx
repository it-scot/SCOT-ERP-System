"use client";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function ProcurementConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  confirming,
  tone = "default",
  onConfirm,
  onOpenChange,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  confirming?: boolean;
  tone?: "default" | "danger";
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={confirming}>Cancel</AlertDialogCancel>
          <button
            type="button"
            disabled={confirming}
            onClick={onConfirm}
            className={
              tone === "danger"
                ? "inline-flex h-9 items-center justify-center rounded-lg bg-rose-600 px-4 text-sm font-medium text-white hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
                : "inline-flex h-9 items-center justify-center rounded-lg bg-steel px-4 text-sm font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
            }
          >
            {confirming ? "Working…" : confirmLabel}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
