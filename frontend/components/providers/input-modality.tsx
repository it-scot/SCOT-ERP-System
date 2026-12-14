"use client";

import { useEffect } from "react";

const ATTRIBUTE = "data-input-modality";

/** Keys that mean the user is moving focus or activating with the keyboard. */
const NAVIGATION_KEYS = new Set([
  "Tab",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "Enter",
  " ",
  "Escape",
]);

/**
 * Keeps `<html data-input-modality="pointer|keyboard">` in sync with the last way the user interacted.
 *
 * Browsers sometimes treat script-driven focus (Radix tabs focus the trigger they activate) as keyboard
 * focus, for example right after a page refresh, so `:focus-visible` rings flash after a mouse click.
 * Styles can gate keyboard rings on this attribute, which only becomes "keyboard" after a real key press.
 */
export function InputModality() {
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute(ATTRIBUTE, "pointer");

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (NAVIGATION_KEYS.has(event.key)) root.setAttribute(ATTRIBUTE, "keyboard");
    };
    const onPointer = () => root.setAttribute(ATTRIBUTE, "pointer");

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("mousedown", onPointer, true);
    window.addEventListener("touchstart", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("mousedown", onPointer, true);
      window.removeEventListener("touchstart", onPointer, true);
      root.removeAttribute(ATTRIBUTE);
    };
  }, []);

  return null;
}
