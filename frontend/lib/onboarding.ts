import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import type {
  CreateStaffPayload,
  EmployeeDocumentKind,
  Gender,
  MaritalStatus,
  Role,
  Title,
} from "@/lib/users";

export type OnboardingStatus =
  | "INVITED"
  | "SUBMITTED"
  | "CONFIRMED"
  | "ENROLLED"
  | "CANCELLED";

export type OnboardingProfileData = {
  title?: Title;
  gender?: Gender;
  maritalStatus?: MaritalStatus;
  nic?: string;
  phone?: string;
  personalEmail?: string;
  address?: string;
  permanentAddress?: string;
  temporaryAddress?: string;
  passportNumber?: string;
  landline?: string;
  personalMobile2?: string;
  emergencyContactName?: string;
  emergencyContactRelationship?: string;
  emergencyContactPhone?: string;
  emergencyContactAddress?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankBranch?: string;
  medicalConditions?: string;
  allergies?: string;
  doctorName?: string;
  doctorPhone?: string;
};

export type PublicOnboardingProfilePayload = OnboardingProfileData & {
  firstName: string;
  lastName: string;
  fullName: string;
  dateOfBirth: string;
};

export type OnboardingDocument = {
  id: string;
  kind: EmployeeDocumentKind;
  fileName: string;
  fileUrl?: string;
  createdAt: string;
};

export type OnboardingAssetHold = {
  id: string;
  notes: string | null;
  assignedAt: string;
  releasedAt: string | null;
  convertedAt: string | null;
  assignmentId: string | null;
  asset: {
    id: string;
    assetCode: string;
    name: string;
    type: string;
    category: string;
    status: string;
    condition: string;
  };
  assignedBy: {
    id: string;
    fullName: string;
    firstName?: string | null;
    lastName?: string | null;
  };
};

export type OnboardingPreparationItem = {
  assetId?: string;
  assetCode?: string;
  name: string;
  serialNumber?: string;
  quantity: number;
};

export type OnboardingCandidate = {
  id: string;
  token?: string;
  status: OnboardingStatus;
  expectedName: string | null;
  expectedEmail: string | null;
  joiningDate: string;
  employeeId: string | null;
  departmentId: string | null;
  department?: {
    id: string;
    name: string;
    code: string | null;
  } | null;
  designation: string | null;
  hodUserId: string | null;
  hodUser?: {
    id: string;
    fullName: string;
    firstName?: string | null;
    lastName?: string | null;
    email: string;
  } | null;
  hodItRequestedItems: string[];
  hodItSubmittedAt: string | null;
  hodAdminRequestedItems: string[];
  hodAdminSubmittedAt: string | null;
  hodItLate: boolean;
  hodAdminLate: boolean;
  notes: string | null;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  dateOfBirth: string | null;
  profileData?: OnboardingProfileData;
  scotEmail: string | null;
  itReadyAt: string | null;
  itReadyBy?: {
    id: string;
    fullName: string;
    firstName?: string | null;
    lastName?: string | null;
  } | null;
  itPreparationItems: OnboardingPreparationItem[];
  adminReadyAt: string | null;
  adminReadyBy?: {
    id: string;
    fullName: string;
    firstName?: string | null;
    lastName?: string | null;
  } | null;
  adminPreparationItems: OnboardingPreparationItem[];
  progressPercent: number;
  submittedAt: string | null;
  confirmedAt: string | null;
  enrolledAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  enrolledUserId: string | null;
  displayName: string;
  documentCount: number;
  documents: OnboardingDocument[];
  assetHolds: OnboardingAssetHold[];
  createdBy: {
    id: string;
    fullName: string;
    firstName?: string | null;
    lastName?: string | null;
  };
  enrolledUser: {
    id: string;
    email: string;
    employeeId: string | null;
    fullName: string;
    firstName?: string | null;
    lastName?: string | null;
  } | null;
};

export type PublicOnboardingInvite = {
  status: OnboardingStatus;
  expectedName: string | null;
  expectedEmail?: string | null;
  joiningDate: string;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  dateOfBirth: string | null;
  profileData?: OnboardingProfileData;
  submittedAt: string | null;
  maxDocumentSizeMB: number;
  documents: OnboardingDocument[];
  open: boolean;
};

export const ONBOARDING_DESIGNATION_PRESETS = [
  "Lecturer Grade 1",
  "Lecturer Grade 2",
  "Academic Coordinator",
] as const;

export const HOD_IT_PRESET_ITEMS = [
  "2P cores Laptop",
  "4P cores Laptop",
  "Wireless Mouse",
  "Headset",
  "Monitor",
  "Mobile Phone with charger",
  "Headphone",
] as const;

export const HOD_ADMIN_PRESET_ITEMS = [
  "Dialog SIM with Package",
  "Table",
  "Chair",
  "Stationary items",
] as const;

export const ONBOARDING_STATUS_LABELS: Record<OnboardingStatus, string> = {
  INVITED: "Invited",
  SUBMITTED: "Submitted",
  CONFIRMED: "Confirmed",
  ENROLLED: "Enrolled",
  CANCELLED: "Cancelled",
};

export const DOCUMENT_KIND_LABELS: Record<EmployeeDocumentKind, string> = {
  NIC: "NIC scan copy",
  BIRTH_CERTIFICATE: "Birth certificate",
  POLICE_REPORT: "Police report",
  MEDICAL_REPORT: "Medical report",
  EDUCATION_CERTIFICATE: "Education certificates",
  BANK_PASSBOOK: "Bank passbook",
  CV: "CV",
  SERVICE_LETTER: "Service letters",
};

export const PUBLIC_DOCUMENT_FIELDS: Array<{
  kind: EmployeeDocumentKind;
  required: boolean;
  multiple: boolean;
  hint: string;
}> = [
  { kind: "NIC", required: true, multiple: false, hint: "JPG, PNG, WEBP, or PDF" },
  { kind: "BIRTH_CERTIFICATE", required: true, multiple: false, hint: "JPG, PNG, WEBP, or PDF" },
  { kind: "POLICE_REPORT", required: false, multiple: false, hint: "Optional · JPG, PNG, WEBP, or PDF" },
  { kind: "MEDICAL_REPORT", required: true, multiple: false, hint: "JPG, PNG, WEBP, or PDF" },
  { kind: "EDUCATION_CERTIFICATE", required: true, multiple: true, hint: "One or more files (up to 8)" },
  { kind: "BANK_PASSBOOK", required: true, multiple: false, hint: "Passbook photo or PDF" },
  { kind: "CV", required: true, multiple: false, hint: "PDF, DOC, or DOCX" },
  { kind: "SERVICE_LETTER", required: true, multiple: true, hint: "One or more files (up to 8)" },
];

export const SCAN_ACCEPT =
  "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp,application/pdf,.pdf";
export const CV_ACCEPT =
  "application/pdf,.pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function fetchOnboardingList(params: {
  actorRole: Role;
  actorUserId: string;
  search?: string;
  status?: string;
}) {
  return apiGet<OnboardingCandidate[]>("/onboarding", {
    actorRole: params.actorRole,
    actorUserId: params.actorUserId,
    search: params.search,
    status: params.status,
  });
}

export function fetchOnboardingDetail(id: string, actorRole: Role, actorUserId: string) {
  return apiGet<OnboardingCandidate>(`/onboarding/${id}`, { actorRole, actorUserId });
}

export function fetchOnboardingDocument(
  candidateId: string,
  documentId: string,
  actorRole: Role,
  actorUserId: string,
) {
  return apiGet<OnboardingDocument & { fileUrl: string }>(
    `/onboarding/${candidateId}/documents/${documentId}`,
    { actorRole, actorUserId },
    { actorUserId },
  );
}

export function createOnboardingInvite(payload: {
  expectedName?: string;
  expectedEmail?: string;
  joiningDate: string;
  departmentId: string;
  designation: string;
  notes?: string;
  actorRole: Role;
  actorUserId: string;
}) {
  return apiPost<OnboardingCandidate>("/onboarding/invites", payload);
}

export function confirmOnboarding(
  id: string,
  payload: {
    employeeId: string;
    departmentId?: string;
    designation?: string;
    actorRole: Role;
    actorUserId: string;
  },
) {
  return apiPatch<OnboardingCandidate>(`/onboarding/${id}/confirm`, payload);
}

export function submitHodItRequirements(
  id: string,
  payload: {
    items: string[];
    actorRole: Role;
    actorUserId: string;
  },
) {
  return apiPatch<OnboardingCandidate>(
    `/onboarding/${id}/hod-it-requirements`,
    payload,
  );
}

export function submitHodAdminRequirements(
  id: string,
  payload: {
    items: string[];
    actorRole: Role;
    actorUserId: string;
  },
) {
  return apiPatch<OnboardingCandidate>(
    `/onboarding/${id}/hod-admin-requirements`,
    payload,
  );
}

export function cancelOnboarding(id: string, actorRole: Role, actorUserId: string) {
  return apiPatch<OnboardingCandidate>(`/onboarding/${id}/cancel`, { actorRole, actorUserId });
}

export function updateOnboardingJoiningDate(
  id: string,
  joiningDate: string,
  actorRole: Role,
  actorUserId: string,
) {
  return apiPatch<OnboardingCandidate>(`/onboarding/${id}/joining-date`, {
    joiningDate,
    actorRole,
    actorUserId,
  });
}

export function deleteOnboarding(id: string, actorRole: Role, actorUserId: string) {
  return apiDelete<{ deleted: true; id: string }>(`/onboarding/${id}`, {
    actorRole,
    actorUserId,
  });
}

export function markOnboardingItReady(
  id: string,
  payload: {
    scotEmail: string;
    items: Array<{
      assetId?: string;
      name: string;
      serialNumber?: string;
      quantity: number;
    }>;
    actorRole: Role;
    actorUserId: string;
  },
) {
  return apiPatch<OnboardingCandidate>(`/onboarding/${id}/it-ready`, payload);
}

export function markOnboardingAdminReady(
  id: string,
  payload: {
    items: Array<{
      assetId?: string;
      name: string;
      serialNumber?: string;
      quantity: number;
    }>;
    actorRole: Role;
    actorUserId: string;
  },
) {
  return apiPatch<OnboardingCandidate>(`/onboarding/${id}/admin-ready`, payload);
}

export function enrollOnboarding(id: string, payload: CreateStaffPayload & { actorUserId: string }) {
  return apiPost<{ candidate: OnboardingCandidate; user: { id: string; email: string } }>(
    `/onboarding/${id}/enroll`,
    payload,
  );
}

export function assignOnboardingAsset(
  id: string,
  payload: {
    assetId: string;
    condition?: "EXCELLENT" | "GOOD" | "FAIR" | "DAMAGED";
    notes?: string;
    actorRole: Role;
    actorUserId: string;
  },
) {
  return apiPost<OnboardingCandidate>(`/onboarding/${id}/assets`, payload);
}

export function releaseOnboardingAsset(
  id: string,
  holdId: string,
  actorRole: Role,
  actorUserId: string,
) {
  return apiPatch<OnboardingCandidate>(`/onboarding/${id}/assets/${holdId}/return`, {
    actorRole,
    actorUserId,
  });
}

export function fetchPublicOnboarding(token: string) {
  return apiGet<PublicOnboardingInvite>(`/onboarding/public/${token}`);
}

export function savePublicOnboardingProfile(
  token: string,
  payload: PublicOnboardingProfilePayload,
) {
  return apiPost<PublicOnboardingInvite>(`/onboarding/public/${token}/profile`, payload);
}

export function uploadPublicOnboardingDocument(
  token: string,
  payload: { kind: EmployeeDocumentKind; fileName: string; fileUrl: string },
) {
  return apiPost<PublicOnboardingInvite>(`/onboarding/public/${token}/documents`, payload);
}

export function deletePublicOnboardingDocument(token: string, documentId: string) {
  return apiDelete<PublicOnboardingInvite>(`/onboarding/public/${token}/documents/${documentId}`);
}

export function completePublicOnboarding(token: string) {
  return apiPost<PublicOnboardingInvite>(`/onboarding/public/${token}/complete`, {});
}

export function onboardingLink(token: string) {
  if (typeof window === "undefined") return `/onboarding/${token}`;
  return `${window.location.origin}/onboarding/${token}`;
}
