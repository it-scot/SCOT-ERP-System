"use client";

import { BookOpen } from "lucide-react";
import { useState } from "react";
import { resolveLibraryCoverUrl } from "@/lib/library";
import { getDeweyCategory, splitDeweyLabel } from "@/lib/library-classification";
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

export type BookCoverSize = "thumb" | "list" | "preview" | "card" | "detail";

const SIZE_CLASSES: Record<BookCoverSize, string> = {
  thumb: "h-16 w-12 rounded-lg",
  list: "h-20 w-[3.75rem] rounded-lg",
  preview: "h-24 w-[4.5rem] rounded-xl",
  card: "h-44 w-full rounded-xl",
  detail: "h-56 w-40 rounded-2xl sm:h-64 sm:w-44",
};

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
  size?: BookCoverSize;
  dull?: boolean;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolved = resolveLibraryCoverUrl(coverImageUrl);
  const showImage = Boolean(resolved) && failedSrc !== resolved;
  const compact = size === "thumb" || size === "list" || size === "preview";

  if (showImage && resolved) {
    return (
      <div
        className={cn(
          "relative shrink-0 overflow-hidden border border-slate-200/80 bg-slate-100 dark:border-border dark:bg-muted",
          SIZE_CLASSES[size],
          dull && "grayscale-[55%] opacity-80",
          className,
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolved}
          alt={title}
          onError={() => setFailedSrc(resolved)}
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
        SIZE_CLASSES[size],
        dull && "grayscale-[65%] opacity-75",
        className,
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-black/25"
      />
      {compact ? (
        <div className="grid size-full place-items-center">
          <BookOpen className="size-5 text-[#f4b700]" />
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 pl-1">
            <span className="max-w-[78%] truncate rounded bg-white/15 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-[#f9d65c] uppercase">
              {(() => {
                const def = getDeweyCategory(category);
                if (def) return `${def.code} · ${def.shortLabel}`;
                const parts = splitDeweyLabel(category);
                return parts.title || "Library";
              })()}
            </span>
            <BookOpen className="size-3.5 shrink-0 text-white/70" />
          </div>
          <div className="pb-6 pl-1">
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
