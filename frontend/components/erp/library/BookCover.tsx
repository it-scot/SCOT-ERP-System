"use client";

import { BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";

const COVER_GRADIENTS = [
  "from-[#071b3c] via-[#13326b] to-[#224c94]",
  "from-emerald-900 via-teal-800 to-cyan-800",
  "from-indigo-950 via-indigo-800 to-blue-800",
  "from-amber-900 via-amber-700 to-yellow-700",
  "from-slate-900 via-slate-700 to-slate-600",
  "from-rose-950 via-rose-800 to-amber-800",
];

function hashPick(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return COVER_GRADIENTS[h % COVER_GRADIENTS.length]!;
}

export function BookCover({
  title,
  author,
  category,
  coverImageUrl,
  size = "card",
  dull = false,
  className,
}: {
  title: string;
  author?: string | null;
  category?: string | null;
  coverImageUrl?: string | null;
  size?: "thumb" | "card" | "detail";
  dull?: boolean;
  className?: string;
}) {
  const sizeClass =
    size === "thumb"
      ? "h-16 w-12 rounded-lg"
      : size === "detail"
        ? "h-56 w-40 rounded-2xl sm:h-64 sm:w-44"
        : "h-44 w-full rounded-xl";

  if (coverImageUrl) {
    return (
      <div
        className={cn(
          "relative shrink-0 overflow-hidden border border-slate-200/80 bg-slate-100 dark:border-border dark:bg-muted",
          sizeClass,
          dull && "grayscale-[55%] opacity-80",
          className,
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={coverImageUrl}
          alt={title}
          className="size-full object-cover"
          loading="lazy"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative flex shrink-0 flex-col justify-between overflow-hidden bg-gradient-to-br p-3 text-white shadow-inner",
        hashPick(title || category || "book"),
        sizeClass,
        dull && "grayscale-[65%] opacity-75",
        className,
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-black/25"
      />
      {size === "thumb" ? (
        <div className="grid size-full place-items-center">
          <BookOpen className="size-5 text-[#f4b700]" />
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-1 pl-1">
            <span className="truncate rounded bg-white/15 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-[#f9d65c] uppercase">
              {category || "Library"}
            </span>
            <BookOpen className="size-3.5 shrink-0 text-white/70" />
          </div>
          <div className="pl-1">
            <p className="line-clamp-3 font-sans text-sm font-bold leading-snug text-white">
              {title}
            </p>
            {author && (
              <p className="mt-1 truncate font-sans text-[11px] text-white/75">
                {author}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
