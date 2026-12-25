"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";

import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { modalSheetContentClass, modalSheetFooterClass } from "@/lib/modal-sheet";
import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

const DialogNoPaddingContext = React.createContext(false);

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-[100] bg-navy/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 dark:bg-black/70",
      className,
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    /** Hide the built-in close (X) control. */
    hideClose?: boolean;
    /** Optional overlay z-index / style when stacking dialogs. */
    overlayClassName?: string;
  }
>(({ className, children, hideClose = false, overlayClassName, ...props }, ref) => {
  const noPadding = /\bp-0\b/.test(className ?? "");
  return (
  <DialogPortal>
    <DialogOverlay className={overlayClassName} />
    <DialogPrimitive.Content
      ref={ref}
      onPointerDownOutside={(event) => {
        // Allow portaled Select / Popover / Combobox menus (z above dialog) to receive clicks.
        const target = event.target as HTMLElement | null;
        if (
          target?.closest(
            "[data-radix-select-content], [data-radix-popper-content-wrapper], [data-slot='popover-content'], [role='listbox']",
          )
        ) {
          props.onPointerDownOutside?.(event);
          return;
        }
        event.preventDefault();
        props.onPointerDownOutside?.(event);
      }}
      onInteractOutside={(event) => {
        const target = event.target as HTMLElement | null;
        if (
          target?.closest(
            "[data-radix-select-content], [data-radix-popper-content-wrapper], [data-slot='popover-content'], [role='listbox']",
          )
        ) {
          props.onInteractOutside?.(event);
          return;
        }
        event.preventDefault();
        props.onInteractOutside?.(event);
      }}
      onEscapeKeyDown={(event) => {
        event.preventDefault();
        props.onEscapeKeyDown?.(event);
      }}
      className={cn(
        modalSheetContentClass,
        "gap-4",
        noPadding ? "p-0 sm:p-0" : "p-4 sm:p-6",
        className,
      )}
      {...props}
    >
      <MobileSheetHandle />
      <DialogNoPaddingContext.Provider value={noPadding}>
        {children}
      </DialogNoPaddingContext.Provider>
      {!hideClose && (
        <DialogPrimitive.Close className="absolute right-2.5 top-2.5 grid size-8 place-items-center rounded-md opacity-70 ring-offset-background cursor-pointer transition-opacity hover:bg-muted hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground sm:right-3 sm:top-3">
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      )}
    </DialogPrimitive.Content>
  </DialogPortal>
  );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("flex flex-col space-y-1.5 pr-8 text-left sm:text-left", className)}
    {...props}
  />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => {
  const noPadding = React.useContext(DialogNoPaddingContext);
  return (
    <div
      className={cn(
        modalSheetFooterClass,
        !noPadding && "-mx-4 -mb-4 mt-2 sm:-mx-6 sm:-mb-6",
        className,
      )}
      {...props}
    />
  );
};
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold leading-none tracking-tight", className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
