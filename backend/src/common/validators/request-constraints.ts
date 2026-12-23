import {
  ValidateBy,
  ValidationOptions,
  type ValidationArguments,
} from 'class-validator';

/** Prisma cuid and similar keys. Empty string is allowed so optional ids can be cleared. */
export const ENTITY_ID_PATTERN = /^$|^[A-Za-z0-9_-]{1,64}$/;

export const PHOTO_DATA_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const PDF_DATA_MIMES = ['application/pdf'] as const;

export const DOCUMENT_DATA_MIMES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;

export const TICKET_DATA_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const ONBOARDING_SCAN_DATA_MIMES = TICKET_DATA_MIMES;

/**
 * Non-empty values must be a `data:<mime>;base64,...` URL whose mime is allowed.
 * `null` and `""` pass so callers can clear an optional file.
 */
export function IsAllowedDataUrl(
  mimes: readonly string[],
  validationOptions?: ValidationOptions,
) {
  const allowed = new Set(mimes.map((mime) => mime.toLowerCase()));
  return ValidateBy(
    {
      name: 'isAllowedDataUrl',
      validator: {
        validate(value: unknown) {
          if (value == null || value === '') return true;
          if (typeof value !== 'string') return false;
          const semi = value.indexOf(';');
          const comma = value.indexOf(',');
          if (!value.startsWith('data:') || semi < 5 || comma < semi)
            return false;
          const mime = value.slice(5, semi).trim().toLowerCase();
          const encoding = value
            .slice(semi + 1, comma)
            .trim()
            .toLowerCase();
          return encoding === 'base64' && allowed.has(mime);
        },
        defaultMessage() {
          return 'File must be a base64 data URL of an allowed type';
        },
      },
    },
    validationOptions,
  );
}

/**
 * Flat JSON object with a small key count and short scalar values.
 * Rejects nested objects and arrays so specifications cannot carry arbitrary payloads.
 */
export function IsBoundedRecord(
  maxBytes = 8_000,
  validationOptions?: ValidationOptions,
) {
  return ValidateBy(
    {
      name: 'isBoundedRecord',
      constraints: [maxBytes],
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          if (value == null) return true;
          if (typeof value !== 'object' || Array.isArray(value)) return false;
          const entries = Object.entries(value as Record<string, unknown>);
          if (entries.length > 40) return false;
          for (const [key, nested] of entries) {
            if (!key || key.length > 80) return false;
            if (
              nested !== null &&
              typeof nested !== 'string' &&
              typeof nested !== 'number' &&
              typeof nested !== 'boolean'
            ) {
              return false;
            }
            if (typeof nested === 'string' && nested.length > 500) return false;
            if (typeof nested === 'number' && !Number.isFinite(nested))
              return false;
          }
          const limit = Number(args.constraints[0] ?? maxBytes);
          return JSON.stringify(value).length <= limit;
        },
        defaultMessage() {
          return 'Value must be a small object of short text or numbers';
        },
      },
    },
    validationOptions,
  );
}
