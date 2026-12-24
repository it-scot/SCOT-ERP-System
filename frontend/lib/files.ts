export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
export const DOCUMENT_ACCEPT = "application/pdf,.pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const PDF_ACCEPT = "application/pdf,.pdf";
export const TICKET_ATTACHMENT_ACCEPT =
  "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp,application/pdf,.pdf";

export const PHOTO_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);
export const DOCUMENT_EXTENSIONS = new Set(["pdf", "doc", "docx"]);
export const TICKET_ATTACHMENT_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "pdf"]);

export const PHOTO_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
export const DOCUMENT_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

/** Permanent-style Staff IDs: 56, 137 */
export const NUMERIC_STAFF_ID_PATTERN = /^\d+$/;
/** Temporary Staff IDs: T1, T2, T11 */
export const TEMPORARY_STAFF_ID_PATTERN = /^T\d+$/i;
/** Either format (stored form uses uppercase T). */
export const STAFF_ID_PATTERN = /^(\d+|T\d+)$/i;

export function fileExtension(fileName: string) {
  const parts = fileName.trim().toLowerCase().split(".");
  return parts.length > 1 ? (parts.pop() ?? "") : "";
}

const DOCUMENT_MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

const SCAN_MIME_BY_EXT: Record<string, string> = {
  ...DOCUMENT_MIME_BY_EXT,
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/** Windows often leaves PDF/DOC MIME empty, which the API then rejects. */
export function withDocumentDataUrlMime(dataUrl: string, fileName: string) {
  const mime = DOCUMENT_MIME_BY_EXT[fileExtension(fileName)];
  const comma = dataUrl.indexOf(",");
  if (!mime || !dataUrl.startsWith("data:") || comma < 0) return dataUrl;
  return `data:${mime};base64,${dataUrl.slice(comma + 1)}`;
}

/** Normalize empty or generic browser MIME types on PDF/image scans. */
export function withScanDataUrlMime(dataUrl: string, fileName: string) {
  const mime = SCAN_MIME_BY_EXT[fileExtension(fileName)];
  const comma = dataUrl.indexOf(",");
  if (!mime || !dataUrl.startsWith("data:") || comma < 0) return dataUrl;
  return `data:${mime};base64,${dataUrl.slice(comma + 1)}`;
}

export function isValidStaffId(value: string) {
  return STAFF_ID_PATTERN.test(value.trim());
}

export function normalizeStaffIdInput(raw: string) {
  return raw.trim().toUpperCase();
}

export function assertPhotoFile(file: File, maxSizeMB: number) {
  const ext = fileExtension(file.name);
  const mimeOk = PHOTO_MIME_TYPES.has(file.type) || PHOTO_EXTENSIONS.has(ext);
  if (!mimeOk) {
    throw new Error("Photos must be JPG, PNG, or WEBP");
  }
  if (file.size > maxSizeMB * 1024 * 1024) {
    throw new Error(`Photos must be ${maxSizeMB} MB or smaller`);
  }
}

export function assertTicketAttachmentFile(file: File, maxSizeMB: number) {
  const ext = fileExtension(file.name);
  const mimeOk =
    PHOTO_MIME_TYPES.has(file.type) ||
    file.type === "application/pdf" ||
    TICKET_ATTACHMENT_EXTENSIONS.has(ext);
  if (!mimeOk) {
    throw new Error("Attachments must be JPG, PNG, WEBP, or PDF");
  }
  if (file.size > maxSizeMB * 1024 * 1024) {
    throw new Error(`Attachments must be ${maxSizeMB} MB or smaller`);
  }
}

export function assertDocumentFile(file: File, maxSizeMB: number) {
  const ext = fileExtension(file.name);
  const mimeOk = DOCUMENT_MIME_TYPES.has(file.type) || DOCUMENT_EXTENSIONS.has(ext);
  if (!mimeOk) {
    throw new Error("Documents must be PDF, DOC, or DOCX");
  }
  if (file.size > maxSizeMB * 1024 * 1024) {
    throw new Error(`Documents must be ${maxSizeMB} MB or smaller`);
  }
}

export function assertPdfFile(file: File, maxSizeMB: number) {
  const ext = fileExtension(file.name);
  const mimeOk = file.type === "application/pdf" || ext === "pdf";
  if (!mimeOk) {
    throw new Error("File must be a PDF");
  }
  if (file.size > maxSizeMB * 1024 * 1024) {
    throw new Error(`PDF files must be ${maxSizeMB} MB or smaller`);
  }
}

export function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.readAsDataURL(file);
  });
}

export function dataUrlBytes(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  const payload = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
}
