/** Drag-affordance bar for mobile bottom sheets. Hidden from `sm` up. */
export function MobileSheetHandle() {
  return (
    <div className="flex shrink-0 justify-center pt-2.5 sm:hidden" aria-hidden>
      <div className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-600" />
    </div>
  );
}
