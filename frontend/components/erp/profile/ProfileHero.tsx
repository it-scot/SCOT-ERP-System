"use client";

import { motion } from "framer-motion";
import { Camera, MapPin } from "lucide-react";
import { useRef, type ChangeEvent } from "react";
import { toast } from "sonner";
import { useSubmitGuard } from "@/components/erp/WriteButton";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  ROLE_LABELS,
  STATUS_LABELS,
  formatStaffCardName,
  formatStaffHeaderName,
  getDesignation,
  initials,
  type UserDetail,
} from "@/lib/users";
import { PHOTO_ACCEPT, assertPhotoFile, dataUrlBytes } from "@/lib/files";
import { fileToCompressedDataUrl } from "@/lib/profile";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { useSettings } from "@/hooks/use-settings";

export function ProfileHero({
  user,
  onImageChange,
  uploading,
}: {
  user: UserDetail;
  onImageChange: (
    field: "profileImageUrl" | "bannerImageUrl",
    value: string,
  ) => Promise<unknown> | void;
  uploading: boolean;
}) {
  const bannerRef = useRef<HTMLInputElement>(null);
  const guard = useSubmitGuard(uploading);
  const photoRef = useRef<HTMLInputElement>(null);
  const { data: settings } = useSettings();
  const maxPhotoSizeMB = settings?.maxPhotoSizeMB ?? DEFAULT_SETTINGS.maxPhotoSizeMB;
  const designation = getDesignation(user);
  const headerName = formatStaffHeaderName(user);

  const onPick = (
    event: ChangeEvent<HTMLInputElement>,
    field: "profileImageUrl" | "bannerImageUrl",
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    void guard.run(async () => {
      let dataUrl: string;
      try {
        assertPhotoFile(file, maxPhotoSizeMB);
        const maxW = field === "bannerImageUrl" ? 1600 : 640;
        const maxH = field === "bannerImageUrl" ? 640 : 640;
        dataUrl = await fileToCompressedDataUrl(file, maxW, maxH);
        if (dataUrlBytes(dataUrl) > maxPhotoSizeMB * 1024 * 1024) {
          throw new Error(`Photos must be ${maxPhotoSizeMB} MB or smaller`);
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not update image");
        return;
      }
      await onImageChange(field, dataUrl);
    });
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: "easeOut" }}
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90"
    >
      <div className="relative h-36 overflow-hidden sm:h-48 md:h-56">
        {user.bannerImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.bannerImageUrl} alt="" className="size-full object-cover" />
        ) : (
          <div className="size-full bg-gradient-to-br from-[#071b3c] via-[#224c94] to-[#071b3c]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#071b3c]/80 via-[#071b3c]/25 to-transparent" />
        <div className="absolute top-3 right-3 sm:top-4 sm:right-4">
          <input
            ref={bannerRef}
            type="file"
            accept={PHOTO_ACCEPT}
            className="hidden"
            onChange={(event) => void onPick(event, "bannerImageUrl")}
          />
          <button
            type="button"
            disabled={guard.pending}
            onClick={() => bannerRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#071b3c]/70 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md transition-all hover:scale-[1.02] hover:bg-[#071b3c]/85 active:scale-[0.98] disabled:opacity-60"
          >
            <Camera className="size-3.5" />
            <span className="hidden sm:inline">Change banner</span>
          </button>
        </div>
      </div>

      <div className="relative px-4 pb-5 sm:px-6 sm:pb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-6">
          <div className="-mt-12 shrink-0 sm:-mt-16">
            <div className="relative size-24 sm:size-28 md:size-32">
              <div className="size-full overflow-hidden rounded-2xl border-4 border-white bg-[#071b3c] shadow-lg ring-2 ring-[#f4b700] dark:border-card">
                {user.profileImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.profileImageUrl}
                    alt={formatStaffCardName(user)}
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="grid size-full place-items-center bg-gradient-to-br from-[#071b3c] to-[#224c94] font-sans text-2xl font-bold text-[#f4b700] sm:text-3xl">
                    {initials(formatStaffCardName(user))}
                  </div>
                )}
              </div>
              <input
                ref={photoRef}
                type="file"
                accept={PHOTO_ACCEPT}
                className="hidden"
                onChange={(event) => void onPick(event, "profileImageUrl")}
              />
              <button
                type="button"
                disabled={guard.pending}
                onClick={() => photoRef.current?.click()}
                className="btn-ghost absolute -right-1 -bottom-1 grid size-8 place-items-center rounded-full border border-slate-200/80 bg-white shadow-sm transition-all hover:scale-105 active:scale-95 disabled:opacity-60 dark:border-border dark:bg-card"
                aria-label="Change profile photo"
              >
                <Camera className="size-3.5" />
              </button>
            </div>
          </div>

          <div className="min-w-0 flex-1 pt-1 sm:pb-1">
            <p className="font-sans text-[11px] font-medium tracking-wider text-[#224c94] uppercase dark:text-primary">
              My Profile
            </p>
            <h1 className="mt-0.5 font-sans text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100">
              {headerName}
            </h1>
            <p className="mt-1 font-sans text-sm text-slate-600 dark:text-slate-300">{designation}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" />
                {user.department?.name ?? "Unassigned"}
              </span>
              <span className="hidden sm:inline">·</span>
              <span className="tabular-nums">{user.employeeId ?? "No staff ID"}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <StatusPill status={STATUS_LABELS[user.status]} />
              <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                {ROLE_LABELS[user.role]}
              </span>
            </div>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
