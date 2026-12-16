import { OnboardingDocumentKind } from '@prisma/client';

export const REQUIRED_SINGLE_DOCS: OnboardingDocumentKind[] = [
  OnboardingDocumentKind.NIC,
  OnboardingDocumentKind.BIRTH_CERTIFICATE,
  OnboardingDocumentKind.MEDICAL_REPORT,
  OnboardingDocumentKind.BANK_PASSBOOK,
  OnboardingDocumentKind.CV,
];

export const REQUIRED_MULTI_DOCS: OnboardingDocumentKind[] = [
  OnboardingDocumentKind.EDUCATION_CERTIFICATE,
  OnboardingDocumentKind.SERVICE_LETTER,
];

export const MULTI_DOC_KINDS = new Set<OnboardingDocumentKind>([
  OnboardingDocumentKind.EDUCATION_CERTIFICATE,
  OnboardingDocumentKind.SERVICE_LETTER,
]);

export const MAX_MULTI_FILES = 8;
export const TOKEN_PATTERN = /^[a-f0-9]{32}$/;
