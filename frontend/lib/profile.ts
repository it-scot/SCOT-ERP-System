export function downloadNamedFile(fileName: string, contents: string, mime = "text/plain") {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const SAFE_INLINE_PREVIEW_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function isSafeExternalOrRelativeUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function dataUrlToBlob(
  dataUrl: string,
  options?: { allowInlineMimeOnly?: boolean },
): { blob: Blob; safeForInlinePreview: boolean } | null {
  const comma = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || comma < 0) return null;
  const header = dataUrl.slice(5, comma);
  const rawMime = (header.split(";")[0]?.trim() || "application/octet-stream").toLowerCase();
  const safeForInlinePreview = SAFE_INLINE_PREVIEW_MIMES.has(rawMime);
  const mime =
    options?.allowInlineMimeOnly && !safeForInlinePreview
      ? "application/octet-stream"
      : rawMime;
  const base64 = dataUrl.slice(comma + 1);
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { blob: new Blob([bytes], { type: mime }), safeForInlinePreview };
  } catch {
    return null;
  }
}

export function downloadFromUrl(url: string, fileName: string) {
  if (url.startsWith("data:")) {
    const decoded = dataUrlToBlob(url, { allowInlineMimeOnly: true });
    if (decoded) {
      const objectUrl = URL.createObjectURL(decoded.blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
      return;
    }
    return;
  }
  if (!isSafeExternalOrRelativeUrl(url)) return;
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function openFileInNewTab(url: string, fileName: string) {
  if (url.startsWith("data:")) {
    const decoded = dataUrlToBlob(url, { allowInlineMimeOnly: true });
    if (decoded) {
      if (!decoded.safeForInlinePreview) {
        downloadFromUrl(url, fileName);
        return;
      }
      const objectUrl = URL.createObjectURL(decoded.blob);
      const opened = window.open(objectUrl, "_blank", "noopener,noreferrer");
      if (!opened) {
        downloadFromUrl(url, fileName);
      }
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      return;
    }
    return;
  }
  if (!isSafeExternalOrRelativeUrl(url)) return;
  window.open(url, "_blank", "noopener,noreferrer");
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read image"));
    image.src = src;
  });
}

export type CompressImageOptions = {
  /**
   * Canvas fill before drawing. Defaults to navy for profile photos.
   * Pass `null` to keep transparency (e.g. campus logo PNG).
   */
  background?: string | null;
  /** Output MIME. Defaults to JPEG, or PNG when `background` is `null`. */
  outputType?: "image/jpeg" | "image/png";
};

export async function fileToCompressedDataUrl(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality = 0.72,
  options?: CompressImageOptions,
) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose an image file");
  }

  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });

  if (file.type === "image/svg+xml") {
    throw new Error("Photos must be JPG, PNG, or WEBP");
  }

  const image = await loadImage(raw);
  const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height);
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    return raw;
  }

  const background = options?.background === undefined ? "#071b3c" : options.background;
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
  } else {
    context.clearRect(0, 0, width, height);
  }

  context.drawImage(image, 0, 0, width, height);
  const outputType =
    options?.outputType ?? (background === null ? "image/png" : "image/jpeg");
  return outputType === "image/png"
    ? canvas.toDataURL("image/png")
    : canvas.toDataURL("image/jpeg", quality);
}

export function cvFileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}
