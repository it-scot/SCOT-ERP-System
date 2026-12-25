import { cn } from "@/lib/utils";

/** Shared mobile bottom-sheet + desktop centered modal surface classes. */
export const modalSheetContentClass = cn(
  // Mobile: full-width bottom sheet
  "fixed inset-x-0 bottom-0 top-auto z-[101] flex w-full max-h-[92dvh] max-w-none translate-x-0 translate-y-0 flex-col overflow-hidden rounded-t-2xl border border-x-0 border-b-0 bg-background shadow-lg duration-200",
  "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
  "data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100",
  // Desktop: centered card
  "sm:inset-auto sm:left-[50%] sm:right-auto sm:top-[50%] sm:bottom-auto sm:max-w-lg sm:translate-x-[-50%] sm:translate-y-[-50%] sm:rounded-2xl sm:border",
  "sm:data-[state=closed]:slide-out-to-bottom-0 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:zoom-in-95",
);

/** Overlay for custom framer-motion modals (not Radix Dialog). */
export const motionModalOverlayClass =
  "fixed inset-0 grid items-end justify-items-center bg-navy/40 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/60";

/** Panel for custom framer-motion modals. Pair with `MobileSheetHandle`. */
export const motionModalPanelClass =
  "flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:rounded-2xl";

export const motionModalPanelEnter = {
  initial: { opacity: 0, y: 28, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 16, scale: 0.98 },
  transition: { type: "spring" as const, stiffness: 360, damping: 30 },
};

/** Footer actions: stacked full-width on mobile, inline on desktop. */
export const modalSheetFooterClass = cn(
  "flex shrink-0 flex-col gap-2 border-t border-slate-200/80 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-700",
  "sm:flex-row sm:items-center sm:justify-end sm:gap-2 sm:space-x-0 sm:px-6 sm:pb-3",
  "[&>div]:w-full sm:[&>div]:w-auto",
  "[&_button]:h-11 [&_button]:w-full [&_button]:justify-center [&_button]:rounded-xl sm:[&_button]:h-9 sm:[&_button]:w-auto sm:[&_button]:rounded-lg",
  "[&_a]:h-11 [&_a]:w-full [&_a]:justify-center [&_a]:rounded-xl sm:[&_a]:h-9 sm:[&_a]:w-auto sm:[&_a]:rounded-lg",
);
