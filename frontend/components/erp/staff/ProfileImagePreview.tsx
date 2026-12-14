"use client";

import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { initials } from "@/lib/users";

export function ProfileImagePreview({
  open,
  onOpenChange,
  name,
  imageUrl,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  imageUrl?: string | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-4 p-4 sm:max-w-[min(92vw,28rem)] sm:p-5">
        <DialogHeader>
          <DialogTitle className="font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {name}
          </DialogTitle>
        </DialogHeader>
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-50 dark:border-border dark:bg-muted/40">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt={name}
              className="mx-auto max-h-[min(70vh,28rem)] w-full object-contain"
            />
          ) : (
            <div className="grid aspect-square place-items-center bg-gradient-navy font-sans text-4xl font-bold text-gold">
              {initials(name)}
            </div>
          )}
        </div>
        <DialogFooter>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="btn-outline h-9 rounded-lg px-4 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            Cancel
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
