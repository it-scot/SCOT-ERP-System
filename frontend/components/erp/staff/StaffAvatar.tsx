"use client";

import Image from "next/image";
import { initials } from "@/lib/users";
import { cn } from "@/lib/utils";

const SIZE_PX = {
  sm: 40,
  md: 48,
} as const;

const SIZE_CLASS = {
  sm: "size-10 text-[11px]",
  md: "size-12 text-xs",
} as const;

export function StaffAvatar({
  name,
  imageUrl,
  size = "sm",
  className,
  alt,
}: {
  name: string;
  imageUrl?: string | null;
  size?: keyof typeof SIZE_PX;
  className?: string;
  alt?: string;
}) {
  const px = SIZE_PX[size];
  const src = imageUrl?.trim() || "";
  const isInlineSrc = src.startsWith("data:") || src.startsWith("blob:");

  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-accent font-semibold text-steel dark:text-primary",
        SIZE_CLASS[size],
        className,
      )}
      aria-hidden={alt ? undefined : true}
    >
      {src ? (
        isInlineSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={alt ?? name}
            width={px}
            height={px}
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <Image
            src={src}
            alt={alt ?? name}
            width={px}
            height={px}
            loading="lazy"
            unoptimized
            className="size-full object-cover"
          />
        )
      ) : (
        <span className="leading-none">{initials(name)}</span>
      )}
    </span>
  );
}
