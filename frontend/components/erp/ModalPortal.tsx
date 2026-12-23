"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Portals custom framer-motion modals directly to `document.body` so they
 * escape `.page-stage` transform stacking contexts, never clip under the top
 * bar, and render above drawers (`z-[75]`) while staying below popovers (`z-[110]`).
 */
export function ModalPortal({ children }: { children: ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}
