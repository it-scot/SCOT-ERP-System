/**
 * Copies text to the clipboard safely across both HTTPS and plain HTTP origins
 * (such as IP-hosted VMs where `navigator.clipboard` is unavailable) and inside
 * focus-trapped dialogs (Radix Dialog / Sheet).
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  if (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    typeof navigator !== "undefined" &&
    navigator.clipboard?.writeText
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback below.
    }
  }

  if (typeof document === "undefined") return false;

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "-9999px";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";

  // Mount inside an active dialog if present so Radix focus-trap doesn't steal focus.
  const openDialog = document.querySelector<HTMLElement>(
    '[role="dialog"][data-state="open"], [role="dialog"]',
  );
  const container = openDialog ?? document.body;
  const previousActive = document.activeElement as HTMLElement | null;

  container.appendChild(textarea);
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    container.removeChild(textarea);
    if (previousActive && typeof previousActive.focus === "function") {
      try {
        previousActive.focus({ preventScroll: true });
      } catch {
        // ignore focus restore failure
      }
    }
  }
}
