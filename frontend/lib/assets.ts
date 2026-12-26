import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import { formatStaffCardName, type Role } from "@/lib/users";

export type AssetCategory = "IT" | "NON_IT";
export type AssetCondition = "EXCELLENT" | "GOOD" | "FAIR" | "DAMAGED";
export type AssetStatus = "AVAILABLE" | "ASSIGNED" | "UNDER_REPAIR" | "RETIRED";
export type AssetManagedBy = "DI" | "ADMIN";
export type RepairType = "INTERNAL" | "EXTERNAL";
export type RepairStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANNOT_REPAIR";
export type ProcurementStatus =
  | "PENDING"
  | "QUOTATIONS_ADDED"
  | "SENT_TO_DI"
  | "VERIFIED_BY_DI"
  | "PENDING_COO"
  | "APPROVED_BY_COO"
  | "PURCHASED"
  | "HANDED_OVER"
  | "REJECTED";
export type AssetMovementType =
  | "CREATED"
  | "UPDATED"
  | "ASSIGNED"
  | "RETURNED"
  | "REPAIR_OPENED"
  | "REPAIR_UPDATED"
  | "STATUS_CHANGED"
  | "RETIRED";

export type AssetStaff = {
  id: string;
  fullName: string;
  firstName?: string | null;
  lastName?: string | null;
  employeeId: string | null;
  email: string;
  role: Role;
  department?: {
    id: string;
    name: string;
    code: string | null;
  } | null;
};

export type AssetTicketRef = {
  id: string;
  ticketNo: string;
  title: string;
  status: string;
};

export type AssetDepartmentRef = {
  id: string;
  name: string;
  code: string | null;
};

export type AssetClassroomRef = {
  id: string;
  name: string;
  location: string;
};

export type AssetAssignment = {
  id: string;
  assetId: string;
  userId: string | null;
  departmentId: string | null;
  classroomId?: string | null;
  assignedAt: string;
  returnedAt: string | null;
  isTemporary: boolean;
  assignedById: string;
  repairRecordId: string | null;
  linkedTicketId?: string | null;
  returnTicketId?: string | null;
  notes: string | null;
  createdAt: string;
  user: AssetStaff | null;
  department: AssetDepartmentRef | null;
  classroom?: AssetClassroomRef | null;
  assignedBy: AssetStaff;
  linkedTicket?: AssetTicketRef | null;
  returnTicket?: AssetTicketRef | null;
  asset?: {
    id: string;
    assetCode: string;
    name: string;
    category: AssetCategory;
    status: AssetStatus;
    managedBy: AssetManagedBy;
  };
};

export type RepairRecord = {
  id: string;
  assetId: string;
  linkedTicketId: string | null;
  reportedById: string;
  faultDescription: string;
  repairType: RepairType;
  supplier: string | null;
  status: RepairStatus;
  partsReplaced: unknown;
  startedAt: string | null;
  completedAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  reportedBy: AssetStaff;
  linkedTicket: AssetTicketRef | null;
  asset?: {
    id: string;
    assetCode: string;
    name: string;
    category: AssetCategory;
    status: AssetStatus;
    managedBy: AssetManagedBy;
  };
};

export type AssetDepartment = {
  id: string;
  name: string;
  code: string | null;
};

export type ScotWarrantySeal = {
  id: string;
  assetId: string;
  sealNumber: string;
  appliedDate: string;
  validUntil: string | null;
  notes: string | null;
  isActive: boolean;
  appliedById: string | null;
  repairRecordId: string | null;
  createdAt: string;
  appliedBy: AssetStaff | null;
};

export type Asset = {
  id: string;
  assetCode: string;
  name: string;
  category: AssetCategory;
  type: string;
  brand: string;
  model: string;
  serialNumber: string;
  specifications: Record<string, unknown> | null;
  condition: AssetCondition;
  status: AssetStatus;
  purchaseDate: string;
  notes: string | null;
  deletionReason: string | null;
  managedBy: AssetManagedBy;
  currentDepartmentId: string | null;
  currentDepartment: AssetDepartment | null;
  hasManufacturerWarranty: boolean;
  warrantyStartDate: string | null;
  warrantyEndDate: string | null;
  warrantyVendor: string | null;
  warrantyNotes: string | null;
  invoiceNumber: string | null;
  invoiceVendor: string | null;
  invoicePhysicalLocation: string | null;
  createdAt: string;
  updatedAt: string;
  assignments: AssetAssignment[];
  repairs?: RepairRecord[];
  scotSeals?: ScotWarrantySeal[];
  _count: { assignments: number; repairs: number };
};

export type SealLookupResult = {
  seal: ScotWarrantySeal;
  asset: Asset;
};

export type ManufacturerWarrantyStatus = "NONE" | "ACTIVE" | "EXPIRED";

export function manufacturerWarrantyStatus(asset: Pick<
  Asset,
  "hasManufacturerWarranty" | "warrantyEndDate"
>): ManufacturerWarrantyStatus {
  if (!asset.hasManufacturerWarranty || !asset.warrantyEndDate) return "NONE";
  const end = asset.warrantyEndDate.slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  return end >= today ? "ACTIVE" : "EXPIRED";
}

export function warrantyDaysRemaining(endDate?: string | null) {
  if (!endDate) return null;
  const end = new Date(`${endDate.slice(0, 10)}T00:00:00.000Z`).getTime();
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`).getTime();
  return Math.round((end - today) / 86_400_000);
}

export type AssetMovement = {
  id: string;
  assetId: string;
  type: AssetMovementType;
  description: string;
  actorId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  asset?: {
    id: string;
    assetCode: string;
    name: string;
    category: AssetCategory;
  };
};

export type Quotation = {
  id: string;
  procurementRequestId: string;
  supplierName: string;
  amount: number;
  fileUrl: string | null;
  fileName: string | null;
  isSelected: boolean;
  notes: string | null;
  createdAt: string;
};

export type ProcurementComment = {
  id: string;
  procurementRequestId: string;
  authorId: string;
  message: string;
  createdAt: string;
  author: AssetStaff;
};

export type ProcurementActivity = {
  id: string;
  procurementRequestId: string;
  actorId: string | null;
  action: string;
  message: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: AssetStaff | null;
};

export type ProcurementRequest = {
  id: string;
  requestedById: string;
  linkedTicketId: string | null;
  /** IT = DI-led; NON_IT = Admin-led (no DI / handover). Defaults IT for legacy rows. */
  category: AssetCategory;
  title: string;
  description: string;
  specifications: string;
  quantity: number;
  status: ProcurementStatus;
  verifiedById: string | null;
  verifiedAt: string | null;
  sentToDiAt: string | null;
  cooApprovedById: string | null;
  cooApprovedAt: string | null;
  purchasedAt: string | null;
  handedOverAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
  requestedBy: AssetStaff;
  verifiedBy: AssetStaff | null;
  cooApprovedBy: AssetStaff | null;
  linkedTicket: AssetTicketRef | null;
  quotations: Quotation[];
  comments: ProcurementComment[];
  activities: ProcurementActivity[];
};

export type AssetsFilters = {
  category?: AssetCategory;
  status?: AssetStatus;
  managedBy?: AssetManagedBy;
  type?: string;
  userId?: string;
  search?: string;
};

export type AssetWarrantyInvoiceFields = {
  hasManufacturerWarranty?: boolean;
  warrantyStartDate?: string | null;
  warrantyEndDate?: string | null;
  warrantyVendor?: string | null;
  warrantyNotes?: string | null;
  invoiceNumber?: string | null;
  invoiceVendor?: string | null;
  invoicePhysicalLocation?: string | null;
};

export type CreateAssetPayload = {
  assetCode: string;
  name: string;
  category: AssetCategory;
  type: string;
  brand: string;
  model: string;
  serialNumber: string;
  specifications?: Record<string, unknown>;
  condition?: AssetCondition;
  purchaseDate: string;
  notes?: string;
  actorUserId: string;
  actorRole: Role;
} & AssetWarrantyInvoiceFields;

export type UpdateAssetPayload = {
  assetCode?: string;
  name?: string;
  type?: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  specifications?: Record<string, unknown> | null;
  condition?: AssetCondition;
  status?: AssetStatus;
  purchaseDate?: string;
  notes?: string;
  actorUserId: string;
  actorRole: Role;
} & AssetWarrantyInvoiceFields;

export type AssignAssetPayload = {
  userId?: string;
  departmentId?: string;
  classroomId?: string;
  isTemporary?: boolean;
  repairRecordId?: string;
  linkedTicketId?: string;
  condition?: AssetCondition;
  notes?: string;
  actorUserId: string;
  actorRole: Role;
};

export type CreateRepairPayload = {
  linkedTicketId?: string;
  faultDescription: string;
  repairType: RepairType;
  supplier?: string;
  status?: RepairStatus;
  partsReplaced?: unknown;
  notes?: string;
  actorUserId: string;
  actorRole: Role;
};

export type UpdateRepairPayload = {
  faultDescription?: string;
  repairType?: RepairType;
  supplier?: string | null;
  status?: RepairStatus;
  partsReplaced?: unknown;
  notes?: string;
  sealNumber?: string;
  sealAppliedDate?: string;
  sealValidUntil?: string;
  sealNotes?: string;
  actorUserId: string;
  actorRole: Role;
};

export type CreateProcurementPayload = {
  title: string;
  description: string;
  specifications: string;
  quantity: number;
  linkedTicketId?: string;
  category?: AssetCategory;
  requestedById: string;
  actorUserId: string;
  actorRole: Role;
};

export type QuotationItemPayload = {
  supplierName: string;
  amount: number;
  fileUrl?: string;
  fileName?: string;
  notes?: string;
};

export type AddQuotationPayload = QuotationItemPayload & {
  actorUserId: string;
  actorRole: Role;
};

export type AddQuotationsBatchPayload = {
  quotations: QuotationItemPayload[];
  actorUserId: string;
  actorRole: Role;
};

export type UpdateQuotationPayload = {
  supplierName?: string;
  amount?: number;
  fileUrl?: string | null;
  fileName?: string | null;
  notes?: string | null;
  actorUserId: string;
  actorRole: Role;
};

export const IT_ASSET_TYPES = [
  "Laptop",
  "Desktop",
  "Monitor",
  "Mouse",
  "Keyboard",
  "Printer",
  "SSD",
  "Projector",
  "Dock",
  "Access Point",
  "Other",
] as const;

export const NON_IT_ASSET_TYPES = [
  "Desk",
  "Chair",
  "Cabinet",
  "Table",
  "Whiteboard",
  "Air Conditioner",
  "Other",
] as const;

export type AssetTypeOption = {
  id: string | null;
  name: string;
  shortCode: string | null;
  source: "builtin" | "custom" | "other";
  isActive: boolean;
  assetCount: number;
  canDelete: boolean;
};

export type AssetTypesResponse = {
  category: AssetCategory;
  types: AssetTypeOption[];
};

export type AssetSpecField = {
  key: string;
  label: string;
  placeholder?: string;
};

export type AssetSpecProfile =
  | { kind: "fields"; fields: AssetSpecField[] }
  | { kind: "generic"; label?: string; placeholder?: string }
  | { kind: "none" };

const COMPUTER_SPEC_FIELDS: AssetSpecField[] = [
  { key: "processor", label: "Processor", placeholder: "Intel Core i7" },
  { key: "ram", label: "RAM", placeholder: "16GB" },
  { key: "storage", label: "Storage", placeholder: "512GB SSD" },
];

const SPEC_PROFILES: Record<string, AssetSpecProfile> = {
  Laptop: { kind: "fields", fields: COMPUTER_SPEC_FIELDS },
  Desktop: { kind: "fields", fields: COMPUTER_SPEC_FIELDS },
  Monitor: {
    kind: "fields",
    fields: [
      { key: "screenSize", label: "Screen size", placeholder: '24"' },
      { key: "resolution", label: "Resolution", placeholder: "1920 × 1080" },
    ],
  },
  Mouse: { kind: "none" },
  Keyboard: { kind: "none" },
  Printer: {
    kind: "fields",
    fields: [
      { key: "printType", label: "Printer type", placeholder: "Laser / Inkjet" },
      { key: "colorMode", label: "Color / Mono", placeholder: "Color" },
    ],
  },
  SSD: {
    kind: "fields",
    fields: [
      { key: "capacity", label: "Capacity", placeholder: "1TB" },
      { key: "interface", label: "Interface", placeholder: "NVMe" },
    ],
  },
  Projector: {
    kind: "fields",
    fields: [
      { key: "lumens", label: "Brightness", placeholder: "4000 lumens" },
      { key: "resolution", label: "Resolution", placeholder: "1080p" },
    ],
  },
  Dock: {
    kind: "fields",
    fields: [{ key: "ports", label: "Ports / notes", placeholder: "USB-C, HDMI, Ethernet" }],
  },
  "Access Point": {
    kind: "fields",
    fields: [
      { key: "wifiStandard", label: "Wi-Fi standard", placeholder: "Wi-Fi 6" },
      { key: "speed", label: "Speed", placeholder: "AX3000" },
    ],
  },
  Desk: { kind: "none" },
  Chair: { kind: "none" },
  Cabinet: {
    kind: "fields",
    fields: [
      { key: "material", label: "Material", placeholder: "Steel / wood" },
      { key: "dimensions", label: "Dimensions", placeholder: "900 × 450 × 1800 mm" },
    ],
  },
  Table: {
    kind: "fields",
    fields: [
      { key: "material", label: "Material", placeholder: "Teak / steel" },
      { key: "dimensions", label: "Dimensions", placeholder: "1600 × 800 mm" },
    ],
  },
  Whiteboard: {
    kind: "fields",
    fields: [
      { key: "dimensions", label: "Dimensions", placeholder: "1200 × 900 mm" },
      { key: "surface", label: "Surface", placeholder: "Magnetic" },
    ],
  },
  "Air Conditioner": {
    kind: "fields",
    fields: [
      { key: "capacity", label: "Capacity", placeholder: "18000 BTU" },
      { key: "acType", label: "AC type", placeholder: "Split / Window" },
    ],
  },
  Other: {
    kind: "generic",
    label: "Specifications",
    placeholder: "Any useful details for this asset…",
  },
};

export function assetSpecProfileForType(typeName: string): AssetSpecProfile {
  const key = typeName.trim();
  if (!key) return { kind: "none" };
  if (SPEC_PROFILES[key]) return SPEC_PROFILES[key];
  return {
    kind: "generic",
    label: "Specifications",
    placeholder: "Any useful details for this asset…",
  };
}

export type NextAssetCodeResponse = {
  category: AssetCategory;
  type: string;
  shortCode: string;
  nextNumber: number;
  assetCode: string;
};

export function assetScopeRole(scope: AssetCategory): Role {
  return scope === "IT" ? "DI" : "ADMIN_LOGISTICS";
}

export function assetScopePath(scope: AssetCategory) {
  return scope === "IT" ? "/assets" : "/inventory";
}

export function assetTypeOptions(scope: AssetCategory): readonly string[] {
  return scope === "IT" ? IT_ASSET_TYPES : NON_IT_ASSET_TYPES;
}

export function assetCategoryCodePrefix(scope: AssetCategory) {
  return scope === "IT" ? "IT" : "NIT";
}

export function assetManagedByLabel(managedBy: AssetManagedBy) {
  return managedBy === "DI" ? "Digital Infrastructure" : "Admin & Logistics";
}

export const ASSET_STATUSES: AssetStatus[] = [
  "AVAILABLE",
  "ASSIGNED",
  "UNDER_REPAIR",
  "RETIRED",
];

export const ASSET_CONDITIONS: AssetCondition[] = [
  "EXCELLENT",
  "GOOD",
  "FAIR",
  "DAMAGED",
];

export const REPAIR_STATUSES: RepairStatus[] = [
  "PENDING",
  "IN_PROGRESS",
  "COMPLETED",
  "CANNOT_REPAIR",
];

export const REPAIR_TYPES: RepairType[] = ["INTERNAL", "EXTERNAL"];

export const ASSET_STATUS_LABELS: Record<AssetStatus, string> = {
  AVAILABLE: "Available",
  ASSIGNED: "Assigned",
  UNDER_REPAIR: "Under Repair",
  RETIRED: "Retired",
};

export const ASSET_CONDITION_LABELS: Record<AssetCondition, string> = {
  EXCELLENT: "Excellent",
  GOOD: "Good",
  FAIR: "Fair",
  DAMAGED: "Damaged",
};

export const REPAIR_STATUS_LABELS: Record<RepairStatus, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In-Progress",
  COMPLETED: "Completed",
  CANNOT_REPAIR: "Cannot repair",
};

export const REPAIR_TYPE_LABELS: Record<RepairType, string> = {
  INTERNAL: "Internal",
  EXTERNAL: "External",
};

export const PROCUREMENT_STATUS_LABELS: Record<ProcurementStatus, string> = {
  PENDING: "Pending",
  QUOTATIONS_ADDED: "Quotations added",
  SENT_TO_DI: "Sent to DI",
  VERIFIED_BY_DI: "Verified",
  PENDING_COO: "Pending COO",
  APPROVED_BY_COO: "COO approved",
  PURCHASED: "Purchased",
  HANDED_OVER: "Handed over",
  REJECTED: "Rejected",
};

/** Non-IT display labels mapped onto the shared enum. */
export const PROCUREMENT_STATUS_LABELS_NON_IT: Record<ProcurementStatus, string> = {
  PENDING: "Draft",
  QUOTATIONS_ADDED: "Quotations added",
  SENT_TO_DI: "Sent to DI",
  VERIFIED_BY_DI: "Verified",
  PENDING_COO: "Sent to COO",
  APPROVED_BY_COO: "Approved",
  PURCHASED: "Purchased",
  HANDED_OVER: "Purchased",
  REJECTED: "Rejected",
};

export function procurementStatusLabel(
  status: ProcurementStatus,
  category: AssetCategory = "IT",
) {
  return category === "NON_IT"
    ? PROCUREMENT_STATUS_LABELS_NON_IT[status]
    : PROCUREMENT_STATUS_LABELS[status];
}

export const PROCUREMENT_TIMELINE_STEPS: Array<{
  key: string;
  label: string;
}> = [
  { key: "PENDING", label: "Pending" },
  { key: "QUOTATIONS_ADDED", label: "Quotations" },
  { key: "SENT_TO_DI", label: "Sent to DI" },
  { key: "VERIFIED_BY_DI", label: "Verified" },
  { key: "APPROVED_BY_COO", label: "COO Approved" },
  { key: "PURCHASED", label: "Purchased" },
  { key: "HANDED_OVER", label: "Handed over" },
];

/** Non-IT: Draft → Quotes → Sent to COO → Approved → Purchased */
export const PROCUREMENT_TIMELINE_STEPS_NON_IT: Array<{
  key: string;
  label: string;
}> = [
  { key: "PENDING", label: "Draft" },
  { key: "QUOTATIONS_ADDED", label: "Quotations" },
  { key: "PENDING_COO", label: "Sent to COO" },
  { key: "APPROVED_BY_COO", label: "Approved" },
  { key: "PURCHASED", label: "Purchased" },
];

export function procurementTimelineSteps(category: AssetCategory = "IT") {
  return category === "NON_IT"
    ? PROCUREMENT_TIMELINE_STEPS_NON_IT
    : PROCUREMENT_TIMELINE_STEPS;
}

export function isProcurementEditable(
  status: ProcurementStatus,
  category: AssetCategory = "IT",
) {
  if (category === "NON_IT") {
    return status === "PENDING" || status === "QUOTATIONS_ADDED";
  }
  return status === "PENDING" || status === "QUOTATIONS_ADDED" || status === "REJECTED";
}

export function isNonItProcurement(request: { category?: AssetCategory | null }) {
  return request.category === "NON_IT";
}

/**
 * Timeline phase for a procurement status.
 * - `completedThrough`: last step index that is green (inclusive). `-1` = none yet.
 * - `inProgress`: amber waiting/working step, or `null` when the reached step is done
 *   and remaining steps are still future (gray).
 *
 * Milestone statuses (Verified, COO Approved, Purchased, Handed over) paint their
 * own step green — not amber.
 */
export function procurementTimelinePhase(
  status: ProcurementStatus,
  category: AssetCategory = "IT",
): { completedThrough: number; inProgress: number | null } {
  if (category === "NON_IT") {
    // Draft → Quotations → Sent to COO → Approved → Purchased
    // Once a status is reached, that step is green; amber = next wait/action.
    switch (status) {
      case "PENDING":
        return { completedThrough: -1, inProgress: 0 };
      case "QUOTATIONS_ADDED":
      case "REJECTED":
        // Quotations done → wait to send to COO.
        return { completedThrough: 1, inProgress: 2 };
      case "PENDING_COO":
        // Sent to COO done → wait for COO decision.
        return { completedThrough: 2, inProgress: 3 };
      case "APPROVED_BY_COO":
        // Approved done → wait for purchase.
        return { completedThrough: 3, inProgress: 4 };
      case "PURCHASED":
      case "HANDED_OVER":
        return { completedThrough: 4, inProgress: null };
      default:
        return { completedThrough: -1, inProgress: 0 };
    }
  }

  // Pending → Quotations → Sent to DI → Verified → COO Approved → Purchased → Handed over
  // Once a status is reached, that step is green; amber = next wait/action.
  switch (status) {
    case "PENDING":
      return { completedThrough: -1, inProgress: 0 };
    case "QUOTATIONS_ADDED":
      // Quotations done → wait to send to DI.
      return { completedThrough: 1, inProgress: 2 };
    case "SENT_TO_DI":
      // Sent to DI done → wait for DI verify.
      return { completedThrough: 2, inProgress: 3 };
    case "REJECTED":
      // DI rejected after send — keep reject highlight on Sent to DI.
      return { completedThrough: 1, inProgress: 2 };
    case "VERIFIED_BY_DI":
    case "PENDING_COO":
      // Verified done → wait for COO.
      return { completedThrough: 3, inProgress: 4 };
    case "APPROVED_BY_COO":
      // COO Approved done → wait for purchase.
      return { completedThrough: 4, inProgress: 5 };
    case "PURCHASED":
      // Purchased done; Handed over stays gray until completed.
      return { completedThrough: 5, inProgress: null };
    case "HANDED_OVER":
      return { completedThrough: 6, inProgress: null };
    default:
      return { completedThrough: -1, inProgress: 0 };
  }
}

/** Highest highlighted step index (completed or in-progress) — used by progress fill. */
export function procurementTimelineIndex(
  status: ProcurementStatus,
  category: AssetCategory = "IT",
) {
  const { completedThrough, inProgress } = procurementTimelinePhase(status, category);
  if (inProgress != null) return inProgress;
  return Math.max(completedThrough, 0);
}

/** 0–1 fill for the connector line through the furthest green/amber step. */
export function procurementTimelineProgress(
  status: ProcurementStatus,
  category: AssetCategory = "IT",
) {
  const steps = procurementTimelineSteps(category);
  const last = steps.length - 1;
  if (last <= 0) return 0;

  const { completedThrough, inProgress } = procurementTimelinePhase(status, category);

  if (status === "REJECTED") {
    return 2 / last;
  }

  // Full track when the last step is completed.
  if (completedThrough >= last) return 1;

  const tip = inProgress != null ? inProgress : completedThrough;
  if (tip < 0) return 0;
  return tip / last;
}

export function currentAssignee(asset: Asset) {
  return asset.assignments.find((row) => !row.returnedAt) ?? null;
}

export function assignmentLabel(assignment: AssetAssignment | null | undefined) {
  if (!assignment) return "—";
  if (assignment.department?.name) {
    return `${assignment.department.name} (Dept)`;
  }
  if (assignment.classroom?.name) {
    return assignment.classroom.location
      ? `${assignment.classroom.name} · ${assignment.classroom.location} (Room)`
      : `${assignment.classroom.name} (Room)`;
  }
  return assignment.user ? formatStaffCardName(assignment.user) : "—";
}

/** Department id for list filtering: direct dept assignment or assignee’s department. */
export function assignmentDepartmentId(assignment: AssetAssignment | null | undefined) {
  if (!assignment) return null;
  return assignment.departmentId ?? assignment.user?.department?.id ?? null;
}

/** Label for where the asset currently sits (stock pool vs holding department/room). */
export function currentDepartmentLabel(asset: Asset) {
  const assignee = currentAssignee(asset);
  if (!assignee) {
    return asset.managedBy === "DI" ? "Stock - DI" : "Stock - Admin";
  }
  if (assignee.classroom?.name) {
    return assignee.classroom.location
      ? `${assignee.classroom.name} (${assignee.classroom.location})`
      : assignee.classroom.name;
  }
  return asset.currentDepartment?.name ?? "—";
}

export function formatAssetDate(value?: string | null) {
  if (!value) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatAssetDateTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Relative time for activity feeds (e.g. "2 hours ago"). */
export function formatRelativeTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const diffMs = date.getTime() - Date.now();
  const abs = Math.abs(diffMs);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const week = 7 * day;
  const month = 30 * day;
  const year = 365 * day;
  if (abs < minute) return "just now";
  if (abs < hour) return rtf.format(Math.round(diffMs / minute), "minute");
  if (abs < day) return rtf.format(Math.round(diffMs / hour), "hour");
  if (abs < week) return rtf.format(Math.round(diffMs / day), "day");
  if (abs < month) return rtf.format(Math.round(diffMs / week), "week");
  if (abs < year) return rtf.format(Math.round(diffMs / month), "month");
  return rtf.format(Math.round(diffMs / year), "year");
}

/** Lucide icon keys resolved in the UI (no emojis). */
export type SpecIconKey =
  | "cpu"
  | "memory"
  | "storage"
  | "monitor"
  | "ruler"
  | "tag"
  | "palette"
  | "printer"
  | "snowflake"
  | "package"
  | "phone"
  | "wifi"
  | "power"
  | "pin"
  | "sparkles";

const SPEC_ICON: Record<string, SpecIconKey> = {
  processor: "cpu",
  cpu: "cpu",
  pcores: "cpu",
  ecores: "cpu",
  generation: "cpu",
  ram: "memory",
  memory: "memory",
  storage: "storage",
  storagesize: "storage",
  storagetype: "storage",
  disk: "storage",
  display: "monitor",
  screen: "monitor",
  screensize: "monitor",
  resolution: "monitor",
  mounttype: "monitor",
  size: "ruler",
  bagsize: "ruler",
  type: "tag",
  printertype: "printer",
  compatibletoner: "printer",
  printcolor: "palette",
  color: "palette",
  duplex: "printer",
  capacity: "snowflake",
  brand: "tag",
  model: "package",
  imei: "phone",
  phonenumber: "phone",
  network: "wifi",
  connectivity: "wifi",
  connector: "power",
  wattage: "power",
  ipaddress: "wifi",
  remoteincluded: "sparkles",
  location: "pin",
  legacycode: "tag",
};

const SPEC_LABEL: Record<string, string> = {
  processor: "Processor",
  cpu: "Processor",
  pcores: "P-Cores",
  ecores: "E-Cores",
  generation: "Generation",
  ram: "RAM",
  memory: "Memory",
  storage: "Storage",
  storagesize: "Storage Size",
  storagetype: "Storage Type",
  disk: "Storage",
  display: "Display",
  screen: "Display",
  screensize: "Screen Size",
  resolution: "Resolution",
  mounttype: "Mount Type",
  size: "Size",
  bagsize: "Bag Size",
  type: "Type",
  printertype: "Printer Type",
  compatibletoner: "Compatible Toner",
  printcolor: "Print Color",
  color: "Color",
  duplex: "Duplex",
  capacity: "Capacity",
  imei: "IMEI",
  phonenumber: "Phone Number",
  network: "Network",
  connectivity: "Connectivity",
  connector: "Connector",
  wattage: "Wattage",
  ipaddress: "IP Address",
  remoteincluded: "Remote Included",
  location: "Location",
  legacycode: "Legacy Code",
};

const HIGHLIGHT_SPEC_ORDER = [
  "processor",
  "ram",
  "storagesize",
  "storage",
  "screensize",
  "phonenumber",
  "network",
  "imei",
  "connectivity",
  "wattage",
  "compatibletoner",
  "bagsize",
  "location",
];

/** Up to `limit` compact spec labels suitable for employee profile asset cards. */
export function assetHighlightSpecs(
  specifications: Record<string, unknown> | null | undefined,
  limit = 3,
): string[] {
  const entries = specEntries(specifications).filter(
    (e) => e.key.trim().toLowerCase() !== "legacycode",
  );
  if (entries.length === 0) return [];
  const byLower = new Map(entries.map((e) => [e.key.trim().toLowerCase(), e]));
  const picked: string[] = [];

  for (const key of HIGHLIGHT_SPEC_ORDER) {
    if (picked.length >= limit) break;
    const entry = byLower.get(key);
    if (!entry) continue;
    if (key === "storagesize") {
      const st = byLower.get("storagetype")?.value;
      picked.push(st ? `${entry.value} ${st}` : entry.value);
    } else if (key === "ram") {
      picked.push(`${entry.value} RAM`);
    } else if (key === "phonenumber") {
      picked.push(entry.value);
    } else if (key === "imei") {
      picked.push(`IMEI ${entry.value}`);
    } else {
      picked.push(entry.value);
    }
  }

  for (const entry of entries) {
    if (picked.length >= limit) break;
    const lower = entry.key.trim().toLowerCase();
    if (
      HIGHLIGHT_SPEC_ORDER.includes(lower) ||
      lower === "storagetype" ||
      lower === "pcores" ||
      lower === "ecores"
    ) {
      continue;
    }
    picked.push(`${entry.label}: ${entry.value}`);
  }

  return picked;
}

export function specEntries(
  specifications: Record<string, unknown> | null | undefined,
): Array<{ key: string; label: string; iconKey: SpecIconKey; value: string }> {
  if (!specifications) return [];
  return Object.entries(specifications)
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== "")
    .map(([key, value]) => {
      const normalized = key.trim().toLowerCase();
      return {
        key,
        label:
          SPEC_LABEL[normalized] ??
          key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()),
        iconKey: SPEC_ICON[normalized] ?? "sparkles",
        value: String(value),
      };
    });
}

export function formatMoney(amount: number) {
  return new Intl.NumberFormat("en-LK", {
    style: "currency",
    currency: "LKR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function specText(specifications: Record<string, unknown> | null | undefined) {
  if (!specifications) return "";
  return Object.entries(specifications)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(" · ");
}

export function partsList(value: unknown): Array<{ name: string; quantity: number }> {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as { name?: unknown; quantity?: unknown };
      if (typeof row.name !== "string" || !row.name.trim()) return null;
      const quantity = Number(row.quantity);
      return { name: row.name.trim(), quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1 };
    })
    .filter((row): row is { name: string; quantity: number } => Boolean(row));
}

export function fetchAssets(filters?: AssetsFilters) {
  return apiGet<Asset[]>("/assets", {
    category: filters?.category,
    status: filters?.status,
    managedBy: filters?.managedBy,
    type: filters?.type,
    userId: filters?.userId,
    search: filters?.search,
  });
}

export type AssetExportRow = {
  id: string;
  employeeNo: string | null;
  employeeName: string | null;
  department: string;
  assetType: string;
  assetCode: string;
  assetName: string;
  brand: string;
  model: string;
  serialNumber: string;
  status: AssetStatus;
  condition: AssetCondition;
  stateLabel: string;
  sealNo: string;
  history: string;
};

export type AssetExportPayload = {
  category: AssetCategory;
  type: string;
  exportedAt: string;
  summary: {
    total: number;
    assigned: number;
    available: number;
    underRepair: number;
    damaged: number;
    retired: number;
  };
  rows: AssetExportRow[];
};

export function fetchAssetsExport(params: {
  category: AssetCategory;
  type?: string;
}) {
  return apiGet<AssetExportPayload>("/assets/export", {
    category: params.category,
    type: params.type && params.type !== "ALL" ? params.type : undefined,
  });
}

export function fetchAssetTypes(
  category: AssetCategory,
  options?: { includeInactive?: boolean },
) {
  return apiGet<AssetTypesResponse>("/assets/types", {
    category,
    includeInactive: options?.includeInactive ? "true" : undefined,
  });
}

export type CreateAssetTypePayload = {
  category: AssetCategory;
  name: string;
  shortCode?: string;
  actorUserId: string;
  actorRole: Role;
};

export type UpdateAssetTypePayload = {
  name?: string;
  shortCode?: string;
  isActive?: boolean;
  actorUserId: string;
  actorRole: Role;
};

export function createAssetType(payload: CreateAssetTypePayload) {
  return apiPost<AssetTypeOption>("/assets/types", payload);
}

export function updateAssetType(id: string, payload: UpdateAssetTypePayload) {
  return apiPatch<AssetTypeOption>(`/assets/types/${id}`, payload);
}

export function deleteAssetType(
  id: string,
  payload: { actorUserId: string; actorRole: Role },
) {
  return apiDelete<{ ok: boolean }>(`/assets/types/${id}`, {
    actorUserId: payload.actorUserId,
    actorRole: payload.actorRole,
  });
}

export function fetchNextAssetCode(category: AssetCategory, type: string) {
  return apiGet<NextAssetCodeResponse>("/assets/next-code", { category, type });
}

export function fetchAsset(id: string) {
  return apiGet<Asset>(`/assets/${id}`);
}

export function fetchAssetBySeal(sealNumber: string) {
  return apiGet<SealLookupResult>(`/assets/seals/${encodeURIComponent(sealNumber.trim())}`);
}

export type IssueScotSealPayload = {
  sealNumber: string;
  appliedDate: string;
  validUntil?: string | null;
  notes?: string;
  actorUserId: string;
  actorRole: Role;
};

export function issueScotSeal(assetId: string, payload: IssueScotSealPayload) {
  return apiPost<Asset>(`/assets/${assetId}/seals`, payload);
}

export function createAsset(payload: CreateAssetPayload) {
  return apiPost<Asset>("/assets", payload);
}

export function updateAsset(id: string, payload: UpdateAssetPayload) {
  return apiPatch<Asset>(`/assets/${id}`, payload);
}

export function deleteAsset(
  id: string,
  payload: { actorUserId: string; actorRole: Role; reason?: string },
) {
  return apiDelete<Asset>(`/assets/${id}`, {
    actorUserId: payload.actorUserId,
    actorRole: payload.actorRole,
    reason: payload.reason?.trim() || undefined,
  });
}

export function assignAsset(assetId: string, payload: AssignAssetPayload) {
  return apiPost<AssetAssignment>(`/assets/${assetId}/assign`, payload);
}

export type AssetDocumentType = "HANDOVER" | "RETURN" | "CLEARANCE";
export type AssetDocumentStatus = "DRAFT" | "CONFIRMED";

export type AssetDocument = {
  id: string;
  documentNo: string;
  type: AssetDocumentType;
  status: AssetDocumentStatus;
  category: AssetCategory;
  employeeId: string;
  issuedById: string;
  assetIds: string[];
  assignmentIds: string[] | null;
  conditions?: Record<string, AssetCondition> | null;
  linkedTicketId?: string | null;
  linkedTicket?: AssetTicketRef | null;
  notes: string | null;
  confirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
  employee: {
    id: string;
    fullName: string;
    firstName?: string | null;
    lastName?: string | null;
    employeeId: string | null;
    email: string;
    department: { id: string; name: string; code: string | null } | null;
  };
  issuedBy: {
    id: string;
    fullName: string;
    firstName?: string | null;
    lastName?: string | null;
    employeeId: string | null;
    email: string;
    role: Role;
  };
  assets?: Array<{
    id: string;
    assetCode: string;
    name: string;
    serialNumber: string;
    condition: AssetCondition;
    category: AssetCategory;
    status: AssetStatus;
    type?: string;
  }>;
};

export type CreateAssetDocumentPayload = {
  type: AssetDocumentType;
  category: AssetCategory;
  employeeUserId: string;
  assetIds: string[];
  assignmentIds?: string[];
  conditions?: Array<{ assetId: string; condition: AssetCondition }>;
  linkedTicketId?: string;
  notes?: string;
  actorUserId: string;
  actorRole: Role;
};

export function createAssetDocument(payload: CreateAssetDocumentPayload) {
  return apiPost<AssetDocument>("/assets/documents", payload);
}

export function confirmAssetDocument(
  id: string,
  payload: { actorUserId: string; actorRole: Role },
) {
  return apiPost<AssetDocument>(`/assets/documents/${id}/confirm`, payload);
}

export function fetchAssetDocument(id: string) {
  return apiGet<AssetDocument>(`/assets/documents/${id}`);
}

export function returnAssignment(
  assignmentId: string,
  payload: {
    condition?: AssetCondition;
    linkedTicketId?: string;
    notes?: string;
    actorUserId: string;
    actorRole: Role;
  },
) {
  return apiPatch<AssetAssignment>(`/asset-assignments/${assignmentId}/return`, payload);
}

/** Handover / assign default: never assigned → Excellent, otherwise Good. */
export function defaultHandoverCondition(asset: Pick<Asset, "_count">): AssetCondition {
  return (asset._count?.assignments ?? 0) === 0 ? "EXCELLENT" : "GOOD";
}

export function fetchAssignments(filters?: {
  category?: AssetCategory;
  userId?: string;
  assetId?: string;
  activeOnly?: boolean;
}) {
  return apiGet<AssetAssignment[]>("/asset-assignments", {
    category: filters?.category,
    userId: filters?.userId,
    assetId: filters?.assetId,
    activeOnly: filters?.activeOnly ? "true" : undefined,
  });
}

export function createRepair(assetId: string, payload: CreateRepairPayload) {
  return apiPost<RepairRecord>(`/assets/${assetId}/repairs`, payload);
}

export function updateRepair(repairId: string, payload: UpdateRepairPayload) {
  return apiPatch<RepairRecord>(`/asset-repairs/${repairId}`, payload);
}

export function fetchRepairs(filters?: {
  assetId?: string;
  status?: RepairStatus;
  repairType?: RepairType;
}) {
  return apiGet<RepairRecord[]>("/asset-repairs", {
    assetId: filters?.assetId,
    status: filters?.status,
    repairType: filters?.repairType,
  });
}

export function fetchAssetHistory(assetId: string) {
  return apiGet<AssetMovement[]>(`/assets/${assetId}/history`);
}

export function fetchAssetMovements(filters?: { assetId?: string; userId?: string }) {
  return apiGet<AssetMovement[]>("/assets/movements", {
    assetId: filters?.assetId,
    userId: filters?.userId,
  });
}

export function fetchProcurement(filters?: {
  status?: ProcurementStatus;
  category?: AssetCategory;
  requestedById?: string;
  linkedTicketId?: string;
}) {
  return apiGet<ProcurementRequest[]>("/procurement", {
    status: filters?.status,
    category: filters?.category,
    requestedById: filters?.requestedById,
    linkedTicketId: filters?.linkedTicketId,
  });
}

export function fetchProcurementRequest(id: string) {
  return apiGet<ProcurementRequest>(`/procurement/${id}`);
}

export async function openQuotationFile(requestId: string, quote: Quotation) {
  let fileUrl = quote.fileUrl;
  if (!fileUrl) {
    const full = await fetchProcurementRequest(requestId);
    fileUrl = full.quotations.find((row) => row.id === quote.id)?.fileUrl ?? null;
  }
  if (!fileUrl) {
    throw new Error("This quotation file is not available");
  }
  const anchor = document.createElement("a");
  anchor.href = fileUrl;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function createProcurement(payload: CreateProcurementPayload) {
  return apiPost<ProcurementRequest>("/procurement", payload);
}

export function addQuotation(requestId: string, payload: AddQuotationPayload) {
  return apiPost<ProcurementRequest>(`/procurement/${requestId}/quotations`, payload);
}

export function addQuotationsBatch(requestId: string, payload: AddQuotationsBatchPayload) {
  return apiPost<ProcurementRequest>(`/procurement/${requestId}/quotations/batch`, payload);
}

export function updateQuotation(
  requestId: string,
  quotationId: string,
  payload: UpdateQuotationPayload,
) {
  return apiPatch<ProcurementRequest>(
    `/procurement/${requestId}/quotations/${quotationId}`,
    payload,
  );
}

export function deleteQuotation(
  requestId: string,
  quotationId: string,
  payload: { actorUserId: string; actorRole: Role },
) {
  return apiDelete<ProcurementRequest>(`/procurement/${requestId}/quotations/${quotationId}`, {
    actorUserId: payload.actorUserId,
    actorRole: payload.actorRole,
  });
}

export function selectQuotation(
  requestId: string,
  quotationId: string,
  payload: { actorUserId: string; actorRole: Role },
) {
  return apiPatch<ProcurementRequest>(
    `/procurement/${requestId}/quotations/${quotationId}/select`,
    payload,
  );
}

export function updateProcurementStatus(
  requestId: string,
  payload: {
    status: ProcurementStatus;
    actorUserId: string;
    actorRole: Role;
    rejectionReason?: string;
  },
) {
  return apiPatch<ProcurementRequest>(`/procurement/${requestId}/status`, payload);
}

export type CreateProcurementCommentPayload = {
  message: string;
  actorUserId: string;
  actorRole: Role;
};

export function fetchProcurementComments(requestId: string) {
  return apiGet<ProcurementComment[]>(`/procurement/${requestId}/comments`);
}

export function addProcurementComment(
  requestId: string,
  payload: CreateProcurementCommentPayload,
) {
  return apiPost<ProcurementComment>(`/procurement/${requestId}/comments`, payload);
}
