import { BadRequestException } from '@nestjs/common';

const EXECUTABLE_EXTENSIONS = new Set([
  'apk',
  'app',
  'asp',
  'aspx',
  'bash',
  'bat',
  'bin',
  'cgi',
  'cmd',
  'com',
  'cpl',
  'deb',
  'dll',
  'dmg',
  'drv',
  'elf',
  'exe',
  'hta',
  'htm',
  'html',
  'iso',
  'jar',
  'js',
  'jse',
  'jsp',
  'lnk',
  'msc',
  'msi',
  'msp',
  'php',
  'phtml',
  'pif',
  'ps1',
  'psd1',
  'psm1',
  'reg',
  'rpm',
  'scr',
  'sh',
  'so',
  'svg',
  'sys',
  'vbs',
  'vbe',
  'wasm',
  'wsf',
  'xhtml',
]);

export type FileSignature =
  'jpeg' | 'png' | 'webp' | 'pdf' | 'doc' | 'docx' | 'xlsx' | 'csv';

const MIME_SIGNATURES: Record<string, FileSignature> = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.ms-excel': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'text/csv': 'csv',
  'text/plain': 'csv',
};

const EXTENSION_SIGNATURES: Record<string, FileSignature> = {
  jpg: 'jpeg',
  jpeg: 'jpeg',
  png: 'png',
  webp: 'webp',
  pdf: 'pdf',
  doc: 'doc',
  xls: 'doc',
  docx: 'docx',
  xlsx: 'xlsx',
  csv: 'csv',
};

export function assertSafeFileName(fileName: string) {
  const base = fileName.trim().split(/[/\\]/).pop() ?? '';
  if (!base || base.includes('\0')) {
    throw new BadRequestException('That file name is not allowed');
  }
  const parts = base.toLowerCase().split('.');
  if (parts.length < 2) return;
  for (const part of parts.slice(1)) {
    if (EXECUTABLE_EXTENSIONS.has(part)) {
      throw new BadRequestException('Executable files are not allowed');
    }
  }
}

export function assertNoExecutableSignature(bytes: Buffer) {
  if (bytes.length < 2) return;
  const mz = bytes[0] === 0x4d && bytes[1] === 0x5a;
  const elf =
    bytes.length >= 4 &&
    bytes[0] === 0x7f &&
    bytes[1] === 0x45 &&
    bytes[2] === 0x4c &&
    bytes[3] === 0x46;
  const macho =
    bytes.length >= 4 &&
    ((bytes[0] === 0xfe && bytes[1] === 0xed && bytes[2] === 0xfa) ||
      (bytes[0] === 0xcf && bytes[1] === 0xfa && bytes[2] === 0xed) ||
      (bytes[0] === 0xce && bytes[1] === 0xfa && bytes[2] === 0xed) ||
      (bytes[0] === 0xca && bytes[1] === 0xfe && bytes[2] === 0xba));
  const shebang = bytes[0] === 0x23 && bytes[1] === 0x21;
  const wasm =
    bytes.length >= 4 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x61 &&
    bytes[2] === 0x73 &&
    bytes[3] === 0x6d;
  if (mz || elf || macho || shebang || wasm) {
    throw new BadRequestException('Executable files are not allowed');
  }
}

export function detectSignature(bytes: Buffer): FileSignature | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return 'jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'png';
  }
  if (
    bytes.length >= 12 &&
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  if (bytes.length >= 5 && bytes.toString('ascii', 0, 5) === '%PDF-') {
    return 'pdf';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  ) {
    return 'doc';
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)
  ) {
    const sample = bytes
      .subarray(0, Math.min(bytes.length, 131072))
      .toString('latin1');
    const lowerSample = sample.toLowerCase();
    // Reject macro-enabled / ActiveX OOXML archives.
    if (
      lowerSample.includes('vbaproject.bin') ||
      lowerSample.includes('activex/')
    ) {
      return null;
    }
    if (sample.includes('word/')) return 'docx';
    if (sample.includes('xl/')) return 'xlsx';
    return null;
  }
  return null;
}

function looksLikePlainText(bytes: Buffer) {
  const head = bytes.subarray(0, Math.min(bytes.length, 4096));
  if (head.includes(0)) return false;
  const text = head
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .trimStart();
  if (!text) return false;
  return !text.startsWith('<') && !text.startsWith('<?');
}

export function assertSignature(options: {
  fileName?: string | null;
  mime?: string | null;
  bytes: Buffer;
  allowed: readonly FileSignature[];
}) {
  if (!options.bytes.length) {
    throw new BadRequestException('The file is empty');
  }
  if (options.fileName) assertSafeFileName(options.fileName);
  assertNoExecutableSignature(options.bytes);

  const allowed = new Set(options.allowed);
  const mime = options.mime?.trim().toLowerCase() ?? '';
  const extension = options.fileName
    ? (options.fileName.trim().toLowerCase().split('.').pop() ?? '')
    : '';
  const expectedFromMime = MIME_SIGNATURES[mime];
  const expectedFromName = EXTENSION_SIGNATURES[extension];

  if (expectedFromMime === 'csv' || expectedFromName === 'csv') {
    if (!allowed.has('csv') || !looksLikePlainText(options.bytes)) {
      throw new BadRequestException(
        'File contents do not match the declared type',
      );
    }
    return;
  }

  const detected = detectSignature(options.bytes);
  if (!detected || !allowed.has(detected)) {
    throw new BadRequestException(
      'File contents do not match the declared type',
    );
  }
  if (expectedFromMime && expectedFromMime !== detected) {
    throw new BadRequestException(
      'File contents do not match the declared type',
    );
  }
  if (expectedFromName && expectedFromName !== detected) {
    throw new BadRequestException(
      'File contents do not match the declared type',
    );
  }
}
