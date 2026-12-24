import { BadRequestException } from '@nestjs/common';
import {
  assertSafeFileName,
  assertSignature,
  type FileSignature,
} from './file-signature';
import { scanForMalware } from './malware-scan';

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
  return parts.length > 1 ? (parts.pop() ?? '') : '';
}

const DOCUMENT_MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

/** Rewrite empty or generic browser MIME types from the file extension. */
export function withDocumentDataUrlMime(dataUrl: string, fileName: string) {
  const mime = DOCUMENT_MIME_BY_EXT[fileExtension(fileName)];
  const comma = dataUrl.indexOf(',');
  if (!mime || !dataUrl.startsWith('data:') || comma < 0) return dataUrl;
  return `data:${mime};base64,${dataUrl.slice(comma + 1)}`;
}

export function parseDataUrl(value: string) {
  const decoded = decodeDataUrl(value);
  if (!decoded) return null;
  return { mime: decoded.mime, bytes: decoded.bytes.length };
}

export function decodeDataUrl(value: string) {
  const comma = value.indexOf(',');
  if (!value.startsWith('data:') || comma < 6) return null;
  const header = value.slice(5, comma);
  const mime = header.split(';')[0]?.trim().toLowerCase() ?? '';
  const encoding = header
    .slice(mime.length)
    .replace(/^;/, '')
    .trim()
    .toLowerCase();
  if (encoding !== 'base64') return null;
  const payload = value.slice(comma + 1).replace(/\s/g, '');
  if (!payload || !/^[A-Za-z0-9+/]+=*$/.test(payload)) {
    throw new BadRequestException('File data is not valid base64');
  }
  return { mime, bytes: Buffer.from(payload, 'base64') };
}

const PHOTO_SIGNATURES: readonly FileSignature[] = ['jpeg', 'png', 'webp'];
const DOCUMENT_SIGNATURES: readonly FileSignature[] = ['pdf', 'doc', 'docx'];
const SCAN_SIGNATURES: readonly FileSignature[] = [
  'jpeg',
  'png',
  'webp',
  'pdf',
];

async function assertDataFile(options: {
  fileName?: string | null;
  dataUrl?: string | null;
  maxSizeMB: number;
  extensions: Set<string>;
  mimes: Set<string>;
  signatures: readonly FileSignature[];
  typeLabel: string;
  sizeLabel: string;
}) {
  if (options.fileName) assertSafeFileName(options.fileName);
  const ext = options.fileName ? fileExtension(options.fileName) : '';
  if (options.fileName && ext && !options.extensions.has(ext)) {
    throw new BadRequestException(options.typeLabel);
  }
  if (!options.dataUrl) return;

  const parsed = decodeDataUrl(options.dataUrl);
  if (!parsed) {
    throw new BadRequestException(
      'File must be a base64 data URL of an allowed type',
    );
  }
  if (parsed.mime && !options.mimes.has(parsed.mime)) {
    throw new BadRequestException(options.typeLabel);
  }
  const maxBytes = Math.round(options.maxSizeMB * 1024 * 1024);
  if (parsed.bytes.length > maxBytes) {
    throw new BadRequestException(options.sizeLabel);
  }
  assertSignature({
    fileName: options.fileName,
    mime: parsed.mime,
    bytes: parsed.bytes,
    allowed: options.signatures,
  });
  await scanForMalware(parsed.bytes);
}

export async function assertUpload(options: {
  kind: UploadKind;
  fileName?: string | null;
  dataUrl?: string | null;
  maxSizeMB: number;
}) {
  const photo = options.kind === 'photo';
  await assertDataFile({
    fileName: options.fileName,
    dataUrl: options.dataUrl,
    maxSizeMB: options.maxSizeMB,
    extensions: photo ? PHOTO_EXTENSIONS : DOCUMENT_EXTENSIONS,
    mimes: photo ? PHOTO_MIME_TYPES : DOCUMENT_MIME_TYPES,
    signatures: photo ? PHOTO_SIGNATURES : DOCUMENT_SIGNATURES,
    typeLabel: photo
      ? 'That photo must be JPG, PNG, or WEBP'
      : 'That document must be PDF, DOC, or DOCX',
    sizeLabel: `${photo ? 'Photos' : 'Documents'} must be ${options.maxSizeMB} MB or smaller`,
  });
}

export async function assertOnboardingFile(options: {
  kind: 'scan' | 'cv';
  fileName?: string | null;
  dataUrl?: string | null;
  maxSizeMB: number;
}) {
  if (options.kind === 'cv') {
    await assertUpload({
      kind: 'document',
      fileName: options.fileName,
      dataUrl: options.dataUrl,
      maxSizeMB: options.maxSizeMB,
    });
    return;
  }

  await assertDataFile({
    fileName: options.fileName,
    dataUrl: options.dataUrl,
    maxSizeMB: options.maxSizeMB,
    extensions: ONBOARDING_SCAN_EXTENSIONS,
    mimes: ONBOARDING_SCAN_MIME_TYPES,
    signatures: SCAN_SIGNATURES,
    typeLabel: 'Scans must be JPG, PNG, WEBP, or PDF',
    sizeLabel: `Files must be ${options.maxSizeMB} MB or smaller`,
  });
}

export async function assertTicketAttachment(options: {
  fileName?: string | null;
  dataUrl?: string | null;
  maxSizeMB: number;
}) {
  await assertDataFile({
    fileName: options.fileName,
    dataUrl: options.dataUrl,
    maxSizeMB: options.maxSizeMB,
    extensions: TICKET_ATTACHMENT_EXTENSIONS,
    mimes: TICKET_ATTACHMENT_MIME_TYPES,
    signatures: SCAN_SIGNATURES,
    typeLabel: 'Attachments must be JPG, PNG, WEBP, or PDF',
    sizeLabel: `Attachments must be ${options.maxSizeMB} MB or smaller`,
  });
}

export async function assertImportFile(options: {
  fileName: string;
  bytes: Buffer;
  maxSizeMB: number;
}) {
  const ext = fileExtension(options.fileName);
  const maxBytes = Math.round(options.maxSizeMB * 1024 * 1024);
  if (options.bytes.length > maxBytes) {
    throw new BadRequestException(
      `Import files must be ${options.maxSizeMB} MB or smaller`,
    );
  }
  if (ext === 'csv') {
    assertSignature({
      fileName: options.fileName,
      mime: 'text/csv',
      bytes: options.bytes,
      allowed: ['csv'],
    });
  } else if (ext === 'xlsx' || ext === 'xls') {
    assertSignature({
      fileName: options.fileName,
      mime:
        ext === 'xlsx'
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'application/vnd.ms-excel',
      bytes: options.bytes,
      allowed: ext === 'xlsx' ? ['xlsx'] : ['doc'],
    });
  } else {
    throw new BadRequestException('File must be .xlsx or .csv');
  }
  await scanForMalware(options.bytes);
}
