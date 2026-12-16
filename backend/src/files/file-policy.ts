import { BadRequestException } from '@nestjs/common';

export const PHOTO_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);
export const DOCUMENT_EXTENSIONS = new Set(['pdf', 'doc', 'docx']);

export const PHOTO_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const DOCUMENT_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export const TICKET_ATTACHMENT_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'pdf',
]);

export const TICKET_ATTACHMENT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export const ONBOARDING_SCAN_EXTENSIONS = TICKET_ATTACHMENT_EXTENSIONS;
export const ONBOARDING_SCAN_MIME_TYPES = TICKET_ATTACHMENT_MIME_TYPES;

export type UploadKind = 'photo' | 'document';

export function fileExtension(fileName: string) {
  const parts = fileName.trim().toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() ?? '' : '';
}

export function parseDataUrl(value: string) {
  if (!value.startsWith('data:')) {
    return null;
  }
  const header = value.slice(5, value.indexOf(','));
  const mime = header.split(';')[0]?.toLowerCase() ?? '';
  const payload = value.slice(value.indexOf(',') + 1);
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  const bytes = Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
  return { mime, bytes };
}

export function assertUpload(options: {
  kind: UploadKind;
  fileName?: string | null;
  dataUrl?: string | null;
  maxSizeMB: number;
}) {
  const ext = options.fileName ? fileExtension(options.fileName) : '';
  const allowedExt =
    options.kind === 'photo' ? PHOTO_EXTENSIONS : DOCUMENT_EXTENSIONS;
  const allowedMime =
    options.kind === 'photo' ? PHOTO_MIME_TYPES : DOCUMENT_MIME_TYPES;
  const label = options.kind === 'photo' ? 'photo' : 'document';
  const types =
    options.kind === 'photo' ? 'JPG, PNG, or WEBP' : 'PDF, DOC, or DOCX';

  if (options.fileName && ext && !allowedExt.has(ext)) {
    throw new BadRequestException(`That ${label} must be ${types}`);
  }

  const parsed = options.dataUrl ? parseDataUrl(options.dataUrl) : null;
  if (parsed) {
    if (parsed.mime && !allowedMime.has(parsed.mime)) {
      throw new BadRequestException(`That ${label} must be ${types}`);
    }
    const maxBytes = Math.round(options.maxSizeMB * 1024 * 1024);
    if (parsed.bytes > maxBytes) {
      throw new BadRequestException(
        `${options.kind === 'photo' ? 'Photos' : 'Documents'} must be ${options.maxSizeMB} MB or smaller`,
      );
    }
  }
}

export function assertOnboardingFile(options: {
  kind: 'scan' | 'cv';
  fileName?: string | null;
  dataUrl?: string | null;
  maxSizeMB: number;
}) {
  if (options.kind === 'cv') {
    assertUpload({
      kind: 'document',
      fileName: options.fileName,
      dataUrl: options.dataUrl,
      maxSizeMB: options.maxSizeMB,
    });
    return;
  }

  const ext = options.fileName ? fileExtension(options.fileName) : '';
  if (options.fileName && ext && !ONBOARDING_SCAN_EXTENSIONS.has(ext)) {
    throw new BadRequestException('Scans must be JPG, PNG, WEBP, or PDF');
  }

  const parsed = options.dataUrl ? parseDataUrl(options.dataUrl) : null;
  if (parsed) {
    if (parsed.mime && !ONBOARDING_SCAN_MIME_TYPES.has(parsed.mime)) {
      throw new BadRequestException('Scans must be JPG, PNG, WEBP, or PDF');
    }
    const maxBytes = Math.round(options.maxSizeMB * 1024 * 1024);
    if (parsed.bytes > maxBytes) {
      throw new BadRequestException(
        `Files must be ${options.maxSizeMB} MB or smaller`,
      );
    }
  }
}

export function assertTicketAttachment(options: {
  fileName?: string | null;
  dataUrl?: string | null;
  maxSizeMB: number;
}) {
  const ext = options.fileName ? fileExtension(options.fileName) : '';
  if (options.fileName && ext && !TICKET_ATTACHMENT_EXTENSIONS.has(ext)) {
    throw new BadRequestException('Attachments must be JPG, PNG, WEBP, or PDF');
  }

  const parsed = options.dataUrl ? parseDataUrl(options.dataUrl) : null;
  if (parsed) {
    if (parsed.mime && !TICKET_ATTACHMENT_MIME_TYPES.has(parsed.mime)) {
      throw new BadRequestException('Attachments must be JPG, PNG, WEBP, or PDF');
    }
    const maxBytes = Math.round(options.maxSizeMB * 1024 * 1024);
    if (parsed.bytes > maxBytes) {
      throw new BadRequestException(
        `Attachments must be ${options.maxSizeMB} MB or smaller`,
      );
    }
  }
}
