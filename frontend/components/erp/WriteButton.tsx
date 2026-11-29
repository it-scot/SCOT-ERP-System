"use client";

import { Loader2 } from "lucide-react";
import {
  useCallback,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const DEBOUNCE_MS = 300;
const TOAST_ID = "submit-guard";

export type SubmitGuard = {
  pending: boolean;
  run: (action: () => Promise<unknown> | unknown) => Promise<boolean>;
};

function pleaseWait() {
  toast.message("Please wait", { id: TOAST_ID });
}

/** Blocks a second write within 300ms, and while a write is still running. */
export function useSubmitGuard(externalPending = false): SubmitGuard {
  const lockUntil = useRef(0);
  const busyRef = useRef(false);
  const externalRef = useRef(externalPending);
  externalRef.current = externalPending;
  const [localPending, setLocalPending] = useState(false);

  const run = useCallback(async (action: () => Promise<unknown> | unknown) => {
    const now = Date.now();
    if (busyRef.current || externalRef.current || now < lockUntil.current) {
      pleaseWait();
      return false;
    }
    busyRef.current = true;
    lockUntil.current = now + DEBOUNCE_MS;
    setLocalPending(true);
    try {
      await action();
    } catch {
      // Mutations toast from onError. Callers that catch keep the screen open.
    } finally {
      const remaining = lockUntil.current - Date.now();
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }
      busyRef.current = false;
      setLocalPending(false);
    }
    return true;
  }, []);

  return { pending: localPending || externalPending, run };
}

type WriteButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** True while the related mutation is in flight. */
  pending?: boolean;
  /** Share one guard across several buttons that start the same kind of write. */
  guard?: SubmitGuard;
  /** Icon-only buttons swap their contents for the spinner. */
  spinner?: "inline" | "replace";
  children?: ReactNode;
};

export function WriteButton({
  pending = false,
  guard,
  spinner = "inline",
  disabled,
  onClick,
  className,
  children,
  type = "button",
  ...rest
}: WriteButtonProps) {
  const internal = useSubmitGuard(guard ? false : pending);
  const active = guard ?? internal;
  const [armed, setArmed] = useState(false);
  const locked = active.pending || pending || armed;
  const showSpinner = armed || pending;
  const full = typeof className === "string" && /\bw-full\b/.test(className);

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    void (async () => {
      let owned = false;
      try {
        await active.run(async () => {
          owned = true;
          setArmed(true);
          await onClick?.(event);
        });
      } finally {
        if (owned) setArmed(false);
      }
    })();
  };

  return (
    <span className={cn("relative", full ? "flex w-full" : "inline-flex max-w-full")}>
      <button
        type={type}
        disabled={Boolean(disabled) || locked}
        aria-busy={locked || undefined}
        onClick={handleClick}
        className={cn(className, "inline-flex items-center justify-center gap-2")}
        {...rest}
      >
        {showSpinner && spinner === "replace" ? (
          <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
        ) : (
          <>
            {showSpinner ? <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden /> : null}
            {children}
          </>
        )}
      </button>
      {locked ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Please wait"
          className="absolute inset-0 z-10 cursor-not-allowed rounded-[inherit] bg-transparent"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            pleaseWait();
          }}
        />
      ) : null}
    </span>
  );
}
