"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  CheckCircle2,
  Laptop,
  Mail,
  Package,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useUser } from "@/hooks/use-users";
import { formatStaffCardName } from "@/lib/users";

const WELCOME_SEEN_PREFIX = "scot-ums-welcome-seen:";

function hasSeenWelcome(userId: string) {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(`${WELCOME_SEEN_PREFIX}${userId}`) === "1";
  } catch {
    return true;
  }
}

function markWelcomeSeen(userId: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${WELCOME_SEEN_PREFIX}${userId}`, "1");
  } catch {
    // ignore storage errors
  }
}

export function NewEmployeeWelcomeModal({
  userId,
  enabled,
}: {
  userId: string | null;
  enabled: boolean;
}) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const alreadySeen = Boolean(
    userId && (dismissedIds.includes(userId) || hasSeenWelcome(userId)),
  );
  const userQuery = useUser(enabled && userId && !alreadySeen ? userId : null);
  const user = userQuery.data;

  // Existing staff who were not onboarded via the portal never need to re-check on future loads.
  useEffect(() => {
    if (user?.id && !user.onboardingEnrolled) {
      markWelcomeSeen(user.id);
    }
  }, [user]);

  const open = Boolean(
    enabled && user?.id && user.onboardingEnrolled && !alreadySeen,
  );

  if (!user || !user.onboardingEnrolled || !open) return null;

  const displayName = formatStaffCardName(user);
  const itItems = Array.isArray(user.onboardingEnrolled.itPreparationItems)
    ? user.onboardingEnrolled.itPreparationItems
    : [];
  const adminItems = Array.isArray(user.onboardingEnrolled.adminPreparationItems)
    ? user.onboardingEnrolled.adminPreparationItems
    : [];

  const dismiss = () => {
    markWelcomeSeen(user.id);
    setDismissedIds((prev) => (prev.includes(user.id) ? prev : [...prev, user.id]));
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) dismiss();
      }}
    >
      <DialogContent hideClose className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-h-[90vh] sm:max-w-xl sm:p-0">
        <div className="relative overflow-hidden bg-gradient-to-br from-[#071b3c] via-[#13326b] to-[#224c94] px-5 py-7 text-center text-white sm:px-6 sm:py-8">
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close"
            className="absolute top-3 right-3 z-20 grid size-9 cursor-pointer place-items-center rounded-full bg-white/15 text-white backdrop-blur-sm transition hover:bg-white/25"
          >
            <X className="size-4" />
          </button>
          {!reduceMotion && (
            <>
              <motion.span
                aria-hidden
                className="pointer-events-none absolute top-5 left-8 text-[#f4b700]/80"
                animate={{ y: [0, -8, 0], opacity: [0.5, 1, 0.5] }}
                transition={{ duration: 2.4, repeat: Infinity }}
              >
                <Sparkles className="size-5" />
              </motion.span>
              <motion.span
                aria-hidden
                className="pointer-events-none absolute right-8 bottom-6 text-[#f4b700]/80"
                animate={{ y: [0, -8, 0], opacity: [0.5, 1, 0.5] }}
                transition={{ duration: 2.4, delay: 0.6, repeat: Infinity }}
              >
                <Sparkles className="size-5" />
              </motion.span>
            </>
          )}

          <div className="relative mx-auto flex size-20 items-center justify-center">
            <motion.div
              initial={{ scale: 0.75, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 240, damping: 18 }}
              className="grid size-16 place-items-center overflow-hidden rounded-2xl bg-white p-1.5 shadow-lg ring-4 ring-[#f4b700]/70"
            >
              <Image
                src="/logo.jpg"
                alt="SCOT Campus"
                width={56}
                height={56}
                className="size-full object-contain"
              />
            </motion.div>
            <span className="absolute right-0 bottom-0 grid size-7 place-items-center rounded-full bg-emerald-500 text-white shadow ring-2 ring-[#071b3c]">
              <CheckCircle2 className="size-4" />
            </span>
          </div>

          <p className="mt-4 text-[11px] font-semibold tracking-[0.2em] text-[#f4b700] uppercase">
            SCOT Campus UMS
          </p>
          <DialogTitle className="mt-1 font-sans text-2xl font-bold text-white">
            Welcome to SCOT Campus, {displayName}!
          </DialogTitle>
          <DialogDescription className="mt-1.5 text-sm text-blue-100">
            Your official SCOT account is active and your onboarding setup is complete.
          </DialogDescription>
        </div>

        <div className="space-y-4 p-4 sm:p-6">
          <div className="grid gap-2.5 rounded-2xl border border-slate-200/80 bg-muted/40 p-4 text-xs sm:grid-cols-2 dark:border-border">
            <div className="flex items-start gap-2 sm:col-span-2">
              <Mail className="mt-0.5 size-4 shrink-0 text-steel dark:text-primary" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                  Official SCOT Email
                </p>
                <p className="break-all font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {user.email}
                </p>
              </div>
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                Staff ID
              </p>
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {user.employeeId ?? "Assigned"}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                Department
              </p>
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {user.department?.name ?? "SCOT Campus"}
              </p>
            </div>
            {user.designation && (
              <div className="sm:col-span-2">
                <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                  Designation
                </p>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  {user.designation}
                </p>
              </div>
            )}
          </div>

          {(itItems.length > 0 || adminItems.length > 0) && (
            <div className="grid gap-3 sm:grid-cols-2">
              {itItems.length > 0 && (
                <div className="rounded-xl border border-slate-200/80 p-3.5 dark:border-border">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                    <Laptop className="size-3.5 text-steel dark:text-primary" />
                    IT Assets Prepared
                  </div>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {itItems.map((item, idx) => (
                      <li key={idx} className="flex justify-between gap-2">
                        <span className="truncate">
                          {item.name}
                          {item.serialNumber ? ` (${item.serialNumber})` : ""}
                        </span>
                        <span className="shrink-0 font-semibold">×{item.quantity}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {adminItems.length > 0 && (
                <div className="rounded-xl border border-slate-200/80 p-3.5 dark:border-border">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                    <Package className="size-3.5 text-steel dark:text-primary" />
                    Admin Assets Prepared
                  </div>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {adminItems.map((item, idx) => (
                      <li key={idx} className="flex justify-between gap-2">
                        <span className="truncate">
                          {item.name}
                          {item.serialNumber ? ` (${item.serialNumber})` : ""}
                        </span>
                        <span className="shrink-0 font-semibold">×{item.quantity}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => {
                dismiss();
                router.push("/profile");
              }}
              className="btn-outline inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium"
            >
              <UserRound className="size-4" />
              View My Profile &amp; Files
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="btn-primary inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-5 text-sm font-semibold"
            >
              Enter SCOT UMS
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
