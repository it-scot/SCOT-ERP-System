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
import { WriteButton } from "@/components/erp/WriteButton";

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
          <WriteButton
            type="button"
            pending={confirming}
            onClick={onConfirm}
            className={
              tone === "danger"
                ? "h-9 rounded-lg bg-rose-600 px-4 text-sm font-medium text-white hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
                : "btn-primary h-9 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
            }
          >
            {confirming ? "Working…" : confirmLabel}
          </WriteButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
