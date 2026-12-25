import type { DataValidation, Worksheet } from "exceljs";
import { SRI_LANKA_BANKS } from "@/lib/sri-lanka-banks";
import { SYSTEM_ADMIN_EMAIL_SET } from "@/lib/system-admins";
import type {
  EmploymentStatus,
  Gender,
  MaritalStatus,
  Role,
  StaffType,
  Title,
  UserDetail,
  UserListItem,
} from "@/lib/users";
import {
  allowsEitherStaffIdFormat,
  formatStaffCardName,
  isInactiveStaff,
  parseEmploymentStatus,
  staffIdMatchesStatus,
  STAFF_FORM_MARITAL_OPTIONS,
  STAFF_FORM_STATUS_OPTIONS,
  STATUS_LABELS,
  usesTemporaryStaffId,
} from "@/lib/users";

/** ExcelJS ships `dataValidations` at runtime; typings omit it on Worksheet. */
type WorksheetWithDataValidations = Worksheet & {
  dataValidations: {
    add(address: string, validation: DataValidation): void;
  };
};

/** Legacy department names accepted on import (mapped to current catalog names). */
const DEPARTMENT_ALIASES: Record<string, string> = {
  business: "School of Business Management",
  "business management": "School of Business Management",
};

/** Legacy designation names accepted on import (mapped to current catalog names). */
const DESIGNATION_ALIASES: Record<string, string> = {
  "intern-front office": "Front Office (Intern)",
  "junior front office executive": "Front Office Junior Executive",
  "junior qa executive": "QA Junior Executive",
  "junior student support executive": "Student Support Junior Executive",
  "head of": "Manager",
  "head of business management": "Manager",
  "head of business studies": "Manager",
  "head of mechanical engineering": "Manager",
  "lecturer — mechanical engineering": "Lecturer - Grade II",
  "lecturer - mechanical engineering": "Lecturer - Grade II",
  "front office executive": "Front Office Executive",
};

/** Required columns (amber in template). `employeeId` may be blank (auto-assign). */
export const STAFF_IMPORT_REQUIRED_HEADERS = [
  "employeeId",
  "employmentStatus",
  "title",
  "gender",
  "fullName",
  "email",
  "department",
  "role",
  "designation",
  "staffType",
  "dateJoined",
] as const;

export const STAFF_IMPORT_OPTIONAL_HEADERS = [
  // Basic
  "firstName",
  "lastName",
  "nic",
  "phone",
  "epfName",
  /** Staff ID of the supervisor (not CUID). Blank → auto-link to department HOD. */
  "supervisorId",
  /** Working shift name (optional; blank → default shift). */
  "workingShift",
  "probationEndDate",
  "resignedDate",
  "dateOfBirth",
  "maritalStatus",
  "address",
  "emergencyContact",
  "emergencyRelationship",
  "emergencyPhone",
  // Personal
  "personalEmail",
  "passportNumber",
  "landline",
  "personalMobile",
  "permanentAddress",
  "temporaryAddress",
  "medicalConditions",
  "allergies",
  "doctorName",
  "doctorPhone",
  "bankName",
  "bankAccountNumber",
  "bankBranch",
  // Spouse
  "spouseTitle",
  "spouseName",
  "spouseNic",
  "spouseDateOfBirth",
  "spouseMobile",
  "spouseMobile2",
  "spouseLandline",
  "spouseWorkplace",
  "spouseDesignation",
  "spouseRelationship",
  "spouseAddress",
  "spouseWorkplaceAddress",
  // Children
  "child1Name",
  "child1DateOfBirth",
  "child1Gender",
  "child2Name",
  "child2DateOfBirth",
  "child2Gender",
  "child3Name",
  "child3DateOfBirth",
  "child3Gender",
  "child4Name",
  "child4DateOfBirth",
  "child4Gender",
  "child5Name",
  "child5DateOfBirth",
  "child5Gender",
  // Secondary roles
  "secondaryRole1",
  "secondaryRole1EffectiveDate",
  "secondaryRole1EndDate",
  "secondaryRole2",
  "secondaryRole2EffectiveDate",
  "secondaryRole2EndDate",
  "secondaryRole3",
  "secondaryRole3EffectiveDate",
  "secondaryRole3EndDate",
] as const;

export const STAFF_IMPORT_TEMPLATE_HEADERS = [
  ...STAFF_IMPORT_REQUIRED_HEADERS,
  ...STAFF_IMPORT_OPTIONAL_HEADERS,
] as const;

export const STAFF_IMPORT_HEADERS = STAFF_IMPORT_TEMPLATE_HEADERS;

export type StaffImportHeader = (typeof STAFF_IMPORT_HEADERS)[number];
export type StaffImportTemplateHeader = StaffImportHeader;

export type StaffImportPreviewError = {
  row: number;
  field?: string;
  message: string;
};

export type StaffImportPreviewRow = {
  row: number;
  fullName: string;
  email: string;
  department: string;
  role: string;
  staffType: string;
  employmentStatus: string;
  gender: string;
  firstName: string;
  lastName: string;
  dateJoined: string;
  errors: StaffImportPreviewError[];
};

/** Staff-assignable roles only. */
export const ROLE_VALUES: Role[] = [
  "CEO",
  "COO",
  "CFO",
  "CAO",
  "HOD",
  "DEPUTY_HOD",
  "EMPLOYEE",
];
const ADMIN_ROLE_VALUES = new Set(["HR", "DI", "ADMIN_LOGISTICS"]);
export const STAFF_TYPE_VALUES: StaffType[] = ["ACADEMIC", "NON_ACADEMIC"];
export const GENDER_VALUES: Gender[] = ["MALE", "FEMALE", "OTHER"];
export const MARITAL_VALUES: MaritalStatus[] = [...STAFF_FORM_MARITAL_OPTIONS];
export const EMPLOYMENT_STATUS_VALUES: EmploymentStatus[] = [...STAFF_FORM_STATUS_OPTIONS];
/** Human labels shown in the Excel employmentStatus dropdown. */
export const EMPLOYMENT_STATUS_LABELS = EMPLOYMENT_STATUS_VALUES.map(
  (status) => STATUS_LABELS[status],
);
export const TITLE_VALUES: Title[] = ["MR", "MRS", "MS", "MISS", "DR", "PROF", "REV"];
/** Spouse title dropdown (matches Add Staff spouse step). */
export const SPOUSE_TITLE_VALUES: Title[] = ["MR", "MRS", "MS", "MISS", "DR", "REV"];
export const BANK_VALUES = [...SRI_LANKA_BANKS];

const ROLE_SET = new Set<string>(ROLE_VALUES);
const STAFF_TYPE_SET = new Set<string>(STAFF_TYPE_VALUES);
const GENDER_SET = new Set<string>(GENDER_VALUES);
const MARITAL_SET = new Set<string>(MARITAL_VALUES);
const TITLE_SET = new Set<string>(TITLE_VALUES);

function normalizeRoleToken(raw: string) {
  return raw.trim().toUpperCase().replace(/[\s-]+/g, "_");
}
const SPOUSE_TITLE_SET = new Set<string>(SPOUSE_TITLE_VALUES);
const BANK_LOOKUP = new Map(BANK_VALUES.map((name) => [name.toLowerCase(), name]));
const REQUIRED_SET = new Set<string>(STAFF_IMPORT_REQUIRED_HEADERS);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const HEADER_ALIASES: Record<string, string> = {
  emergencyName: "emergencyContact",
  emergencyRelation: "emergencyRelationship",
  resignedAt: "resignedDate",
  resignedTerminatedDate: "resignedDate",
  officialPhone: "phone",
  personalMobile2: "personalMobile",
  spousePhone: "spouseMobile",
  spouseMobile1: "spouseMobile",
  "Supervisor ID": "supervisorId",
  supervisorStaffId: "supervisorId",
  supervisorEmployeeId: "supervisorId",
};

/** Google Form / Sheet export columns that must never map or error. */
function isIgnoredImportHeader(name: string) {
  return name.trim().toLowerCase() === "timestamp";
}

function invalidEnumMessage(field: string, value: string, allowed: string[]) {
  return `Invalid ${field} "${value}". Allowed values: ${allowed.join(", ")}`;
}

function colLetter(index1Based: number): string {
  let n = index1Based;
  let s = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]!;
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else inQuotes = false;
      } else current += char;
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      continue;
    }
    if (char === ",") {
      cells.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current);
  return cells.map((c) => c.trim());
}

function parseCsvRows(text: string): string[][] {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  return normalized
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map(splitCsvLine);
}

function cellToString(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof value === "object" && value !== null && "text" in value) {
    return String((value as { text: string }).text ?? "").trim();
  }
  if (typeof value === "object" && value !== null && "result" in value) {
    return cellToString((value as { result: unknown }).result);
  }
  return String(value).trim();
}

async function parseXlsxRows(file: File): Promise<string[][]> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const sheet =
    workbook.getWorksheet("Staff") ??
    workbook.worksheets.find((ws) => !ws.name.startsWith("_")) ??
    workbook.worksheets[0];
  if (!sheet) return [];
  const table: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values = row.values as Array<string | number | Date | null | undefined>;
    const cells: string[] = [];
    for (let i = 1; i < values.length; i += 1) cells.push(cellToString(values[i]));
    if (cells.some((c) => c.length > 0)) table.push(cells);
  });
  return table;
}

function resolveHeaderName(raw: string): string {
  const trimmed = raw.trim();
  return HEADER_ALIASES[trimmed] ?? trimmed;
}

/**
 * Download .xlsx template with all Add Staff fields + dropdowns.
 * Amber headers = required columns; gray = optional (`employeeId` gray — blank auto-assigns).
 */
export async function downloadStaffImportTemplate(options: {
  departmentNames: string[];
  designationNames: string[];
  shiftNames?: string[];
}) {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SCOT Campus UMS";

  const sheet = workbook.addWorksheet("Staff", {
    views: [{ state: "frozen", ySplit: 1 }],
  }) as WorksheetWithDataValidations;

  const headerRow = sheet.addRow([...STAFF_IMPORT_TEMPLATE_HEADERS]);
  headerRow.height = 24;
  headerRow.alignment = { vertical: "middle", wrapText: true };

  STAFF_IMPORT_TEMPLATE_HEADERS.forEach((header, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.font = { bold: true, color: { argb: "FF0F172A" } };
    const amberRequired = REQUIRED_SET.has(header) && header !== "employeeId";
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: amberRequired ? "FFFDE68A" : "FFE2E8F0" },
    };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FF94A3B8" } },
    };
  });

  const depts =
    options.departmentNames.length > 0
      ? [...options.departmentNames].sort((a, b) => a.localeCompare(b))
      : ["HR", "ME"];
  const designations =
    options.designationNames.length > 0
      ? [...options.designationNames].sort((a, b) => a.localeCompare(b))
      : ["Lecturer - Grade II"];
  const shifts =
    options.shiftNames && options.shiftNames.length > 0
      ? [...options.shiftNames].sort((a, b) => a.localeCompare(b))
      : [];
  const sampleDept = depts.includes("ME") ? "ME" : depts[0]!;
  const sampleDesignation = designations.includes("Lecturer - Grade II")
    ? "Lecturer - Grade II"
    : designations[0]!;
  const sampleShift = shifts[0] ?? "";

  const sample: Record<string, string> = {
    employeeId: "",
    title: "MR",
    gender: "MALE",
    fullName: "Kasun Chamara Lakmal Rathnayake",
    email: "sample.staff@scot.lk",
    department: sampleDept,
    role: "EMPLOYEE",
    designation: sampleDesignation,
    staffType: "ACADEMIC",
    employmentStatus: STATUS_LABELS.PERMANENT,
    dateJoined: "2024-01-15",
    workingShift: sampleShift,
    firstName: "Kasun",
    lastName: "Rathnayake",
    nic: "199012345678",
    phone: "+94770000000",
    dateOfBirth: "1994-06-09",
    maritalStatus: "SINGLE",
    personalEmail: "kasun.personal@gmail.com",
    personalMobile: "+94771234567",
    bankName: "Bank of Ceylon",
  };
  sheet.addRow(STAFF_IMPORT_TEMPLATE_HEADERS.map((h) => sample[h] ?? ""));

  for (let r = 3; r <= 40; r += 1) {
    sheet.addRow(STAFF_IMPORT_TEMPLATE_HEADERS.map(() => ""));
  }

  const lists = workbook.addWorksheet("_DropdownLists");
  lists.state = "veryHidden";

  const writeListColumn = (col: number, values: string[]) => {
    values.forEach((value, index) => {
      lists.getCell(index + 1, col).value = value;
    });
  };

  writeListColumn(1, depts);
  writeListColumn(2, ROLE_VALUES);
  writeListColumn(3, STAFF_TYPE_VALUES);
  writeListColumn(4, GENDER_VALUES);
  writeListColumn(5, MARITAL_VALUES);
  writeListColumn(6, EMPLOYMENT_STATUS_LABELS);
  writeListColumn(7, TITLE_VALUES);
  writeListColumn(8, designations);
  writeListColumn(9, BANK_VALUES);
  writeListColumn(10, SPOUSE_TITLE_VALUES);
  if (shifts.length > 0) writeListColumn(11, shifts);

  const headerIndex = Object.fromEntries(
    STAFF_IMPORT_TEMPLATE_HEADERS.map((h, i) => [h, i + 1]),
  ) as Record<string, number>;

  const addListValidation = (
    field: string,
    listCol: number,
    listLen: number,
    allowBlank: boolean,
  ) => {
    const col = headerIndex[field];
    if (!col || listLen < 1) return;
    const letter = colLetter(col);
    const listLetter = colLetter(listCol);
    const formula = `'${lists.name}'!$${listLetter}$1:$${listLetter}$${listLen}`;
    sheet.dataValidations.add(`${letter}2:${letter}500`, {
      type: "list",
      allowBlank,
      formulae: [formula],
      showErrorMessage: true,
      errorStyle: "error",
      errorTitle: "Invalid value",
      error: `Please select a valid ${field} from the dropdown.`,
      showInputMessage: true,
      promptTitle: field,
      prompt: allowBlank ? `Select a ${field} (optional)` : `Select a ${field}`,
    });
  };

  addListValidation("department", 1, depts.length, false);
  addListValidation("role", 2, ROLE_VALUES.length, false);
  addListValidation("staffType", 3, STAFF_TYPE_VALUES.length, false);
  addListValidation("gender", 4, GENDER_VALUES.length, false);
  addListValidation("maritalStatus", 5, MARITAL_VALUES.length, true);
  addListValidation("employmentStatus", 6, EMPLOYMENT_STATUS_LABELS.length, false);
  addListValidation("title", 7, TITLE_VALUES.length, false);
  addListValidation("designation", 8, designations.length, false);
  addListValidation("bankName", 9, BANK_VALUES.length, true);
  addListValidation("spouseTitle", 10, SPOUSE_TITLE_VALUES.length, true);
  if (shifts.length > 0) addListValidation("workingShift", 11, shifts.length, true);
  for (let n = 1; n <= 5; n += 1) {
    addListValidation(`child${n}Gender`, 4, GENDER_VALUES.length, true);
  }

  STAFF_IMPORT_TEMPLATE_HEADERS.forEach((header, index) => {
    sheet.getColumn(index + 1).width = Math.min(28, Math.max(12, header.length + 2));
  });

  workbook.views = [
    {
      x: 0,
      y: 0,
      width: 12000,
      height: 8000,
      firstSheet: 0,
      activeTab: 0,
      visibility: "visible",
    },
  ];

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "scot-staff-import-template.xlsx";
  anchor.click();
  URL.revokeObjectURL(url);
}

export function previewStaffImportTable(
  table: string[][],
  options: {
    departmentNames: string[];
    designationNames: string[];
    existingEmails: Set<string>;
    existingEmployeeIds: Set<string>;
  },
): { rows: StaffImportPreviewRow[]; errors: StaffImportPreviewError[] } {
  const errors: StaffImportPreviewError[] = [];
  if (table.length === 0) {
    return { rows: [], errors: [{ row: 0, message: "Import file is empty" }] };
  }

  const headerCells = table[0]!.map((h) => resolveHeaderName(h));
  const headerIndex = new Map<string, number>();
  headerCells.forEach((name, index) => {
    if (!name || isIgnoredImportHeader(name)) return;
    headerIndex.set(name, index);
  });

  for (const required of STAFF_IMPORT_REQUIRED_HEADERS) {
    if (!headerIndex.has(required)) {
      errors.push({
        row: 1,
        field: required,
        message: `Missing required column: ${required}`,
      });
    }
  }
  if (errors.length > 0) return { rows: [], errors };

  const deptLookup = new Map(
    options.departmentNames.map((name) => [name.trim().toLowerCase(), name]),
  );
  const designationLookup = new Map(
    options.designationNames.map((name) => [name.trim().toLowerCase(), name]),
  );
  const seenEmails = new Set<string>();
  const seenEmployeeIds = new Set<string>();
  const rows: StaffImportPreviewRow[] = [];
  const STAFF_ID_RE = /^(\d+|T\d+)$/i;

  // Collect Staff IDs from the file first (for supervisor cross-checks).
  const fileStaffIds = new Set<string>();
  for (let i = 1; i < table.length; i += 1) {
    const line = table[i]!;
    if (line.every((value) => !String(value ?? "").trim())) continue;
    const idx = headerIndex.get("employeeId");
    const raw = idx === undefined ? "" : (line[idx] ?? "").trim().toUpperCase();
    if (raw && STAFF_ID_RE.test(raw)) fileStaffIds.add(raw);
  }

  const get = (line: string[], key: string) => {
    const idx = headerIndex.get(key);
    return idx === undefined ? "" : (line[idx] ?? "").trim();
  };

  for (let i = 1; i < table.length; i += 1) {
    const line = table[i]!;
    const rowNum = i + 1;
    if (line.every((value) => !String(value ?? "").trim())) continue;

    const rowErrors: StaffImportPreviewError[] = [];
    const fullName = get(line, "fullName");
    const email = get(line, "email").toLowerCase();
    const department = get(line, "department");
    const role = normalizeRoleToken(get(line, "role"));
    const staffType = get(line, "staffType").toUpperCase();
    const employmentStatusRaw = get(line, "employmentStatus");
    const employmentStatus = parseEmploymentStatus(employmentStatusRaw);
    const gender = get(line, "gender").toUpperCase();
    const employeeId = get(line, "employeeId");
    const firstName = get(line, "firstName");
    const lastName = get(line, "lastName");
    const dateJoined = get(line, "dateJoined");
    const title = get(line, "title").toUpperCase();
    const designation = get(line, "designation").replace(/\s+/g, " ").trim();
    const maritalStatus = get(line, "maritalStatus").toUpperCase();
    const personalEmail = get(line, "personalEmail").toLowerCase();
    const spouseTitle = get(line, "spouseTitle").toUpperCase();
    const bankName = get(line, "bankName");

    if (!title) {
      rowErrors.push({ row: rowNum, field: "title", message: "title is required" });
    } else if (!TITLE_SET.has(title)) {
      rowErrors.push({
        row: rowNum,
        field: "title",
        message: invalidEnumMessage("title", title, TITLE_VALUES),
      });
    }

    if (!designation) {
      rowErrors.push({
        row: rowNum,
        field: "designation",
        message: "designation is required",
      });
    } else {
      const designationKey = designation.toLowerCase();
      const aliased = DESIGNATION_ALIASES[designationKey];
      const matched =
        designationLookup.get(designationKey) ??
        (aliased ? designationLookup.get(aliased.toLowerCase()) : undefined);
      if (!matched) {
        rowErrors.push({
          row: rowNum,
          field: "designation",
          message: `Unknown designation "${designation}". Use a value from the designation dropdown.`,
        });
      }
    }

    if (!fullName) {
      rowErrors.push({ row: rowNum, field: "fullName", message: "fullName is required" });
    }
    if (!email) {
      rowErrors.push({ row: rowNum, field: "email", message: "email is required" });
    } else if (!EMAIL_RE.test(email)) {
      rowErrors.push({ row: rowNum, field: "email", message: "email is invalid" });
    } else if (SYSTEM_ADMIN_EMAIL_SET.has(email)) {
      rowErrors.push({
        row: rowNum,
        field: "email",
        message: `${email} is a reserved administrator login and cannot be imported as staff`,
      });
    } else if (options.existingEmails.has(email)) {
      rowErrors.push({
        row: rowNum,
        field: "email",
        message: `Email already exists: ${email}`,
      });
    } else if (seenEmails.has(email)) {
      rowErrors.push({
        row: rowNum,
        field: "email",
        message: `Duplicate email in file: ${email}`,
      });
    }

    if (!department) {
      rowErrors.push({
        row: rowNum,
        field: "department",
        message: "department is required",
      });
    } else {
      const deptKey = department.toLowerCase();
      const aliased = DEPARTMENT_ALIASES[deptKey];
      const matchedDept =
        deptLookup.get(deptKey) ??
        (aliased ? deptLookup.get(aliased.toLowerCase()) : undefined);
      if (!matchedDept) {
        rowErrors.push({
          row: rowNum,
          field: "department",
          message: `Unknown department "${department}". Use a name from the department dropdown.`,
        });
      }
    }

    if (!role) rowErrors.push({ row: rowNum, field: "role", message: "role is required" });
    else if (ADMIN_ROLE_VALUES.has(role)) {
      rowErrors.push({
        row: rowNum,
        field: "role",
        message: `${role} is an administrator role and cannot be assigned to staff`,
      });
    } else if (!ROLE_SET.has(role)) {
      rowErrors.push({
        row: rowNum,
        field: "role",
        message: invalidEnumMessage("role", role, ROLE_VALUES),
      });
    }

    if (!staffType) {
      rowErrors.push({ row: rowNum, field: "staffType", message: "staffType is required" });
    } else if (!STAFF_TYPE_SET.has(staffType)) {
      rowErrors.push({
        row: rowNum,
        field: "staffType",
        message: invalidEnumMessage("staffType", staffType, STAFF_TYPE_VALUES),
      });
    }

    if (!employmentStatusRaw) {
      rowErrors.push({
        row: rowNum,
        field: "employmentStatus",
        message: "employmentStatus is required",
      });
    } else if (!employmentStatus) {
      rowErrors.push({
        row: rowNum,
        field: "employmentStatus",
        message: invalidEnumMessage(
          "employmentStatus",
          employmentStatusRaw,
          EMPLOYMENT_STATUS_LABELS,
        ),
      });
    }

    if (!gender) {
      rowErrors.push({ row: rowNum, field: "gender", message: "gender is required" });
    } else if (!GENDER_SET.has(gender)) {
      rowErrors.push({
        row: rowNum,
        field: "gender",
        message: invalidEnumMessage("gender", gender, GENDER_VALUES),
      });
    }
    if (maritalStatus && !MARITAL_SET.has(maritalStatus)) {
      rowErrors.push({
        row: rowNum,
        field: "maritalStatus",
        message: invalidEnumMessage("maritalStatus", maritalStatus, MARITAL_VALUES),
      });
    }
    if (spouseTitle && !SPOUSE_TITLE_SET.has(spouseTitle)) {
      rowErrors.push({
        row: rowNum,
        field: "spouseTitle",
        message: invalidEnumMessage("spouseTitle", spouseTitle, SPOUSE_TITLE_VALUES),
      });
    }
    if (personalEmail && !EMAIL_RE.test(personalEmail)) {
      rowErrors.push({
        row: rowNum,
        field: "personalEmail",
        message: "personalEmail is invalid",
      });
    }
    if (bankName && !BANK_LOOKUP.has(bankName.toLowerCase())) {
      rowErrors.push({
        row: rowNum,
        field: "bankName",
        message: invalidEnumMessage("bankName", bankName, BANK_VALUES),
      });
    }

    if (!dateJoined) {
      rowErrors.push({
        row: rowNum,
        field: "dateJoined",
        message: "dateJoined is required (YYYY-MM-DD)",
      });
    } else if (!DATE_RE.test(dateJoined)) {
      rowErrors.push({
        row: rowNum,
        field: "dateJoined",
        message: "dateJoined must be YYYY-MM-DD",
      });
    }

    for (const field of [
      "resignedDate",
      "probationEndDate",
      "dateOfBirth",
      "spouseDateOfBirth",
    ] as const) {
      const value = get(line, field);
      if (value && !DATE_RE.test(value)) {
        rowErrors.push({
          row: rowNum,
          field,
          message: `${field} must be YYYY-MM-DD`,
        });
      }
    }

    if (employeeId) {
      const normalizedId = employeeId.trim().toUpperCase();
      const statusForId = employmentStatus as EmploymentStatus | null;
      const idMatches =
        statusForId != null
          ? staffIdMatchesStatus(normalizedId, statusForId)
          : STAFF_ID_RE.test(normalizedId);
      if (!idMatches) {
        rowErrors.push({
          row: rowNum,
          field: "employeeId",
          message:
            statusForId && usesTemporaryStaffId(statusForId)
              ? "employeeId must look like T1, T2, T11 for Intern / Trainee / Contract"
              : statusForId && allowsEitherStaffIdFormat(statusForId)
                ? "employeeId must be digits (56) or temporary T# (T1) for Resigned / Terminated / Dismissed"
                : "employeeId must contain numbers only for this employment status",
        });
      } else if (options.existingEmployeeIds.has(normalizedId)) {
        rowErrors.push({
          row: rowNum,
          field: "employeeId",
          message: `Staff ID already exists: ${normalizedId}`,
        });
      } else if (seenEmployeeIds.has(normalizedId)) {
        rowErrors.push({
          row: rowNum,
          field: "employeeId",
          message: `Duplicate Staff ID in file: ${normalizedId}`,
        });
      } else seenEmployeeIds.add(normalizedId);
    }

    const supervisorRaw = get(line, "supervisorId");
    if (supervisorRaw) {
      const normalizedSupervisor = supervisorRaw.trim().toUpperCase();
      if (!STAFF_ID_RE.test(normalizedSupervisor)) {
        rowErrors.push({
          row: rowNum,
          field: "supervisorId",
          message:
            "supervisorId must be a Staff ID (digits like 56, or temporary T# like T1)",
        });
      } else {
        const ownId = employeeId.trim().toUpperCase();
        if (ownId && normalizedSupervisor === ownId) {
          rowErrors.push({
            row: rowNum,
            field: "supervisorId",
            message: "supervisorId cannot be the same as employeeId",
          });
        } else if (
          !options.existingEmployeeIds.has(normalizedSupervisor) &&
          !fileStaffIds.has(normalizedSupervisor)
        ) {
          rowErrors.push({
            row: rowNum,
            field: "supervisorId",
            message: `Unknown Supervisor ID "${normalizedSupervisor}". Use an existing Staff ID or one from this file.`,
          });
        }
      }
    }

    for (let n = 1; n <= 5; n += 1) {
      const name = get(line, `child${n}Name`);
      const dob = get(line, `child${n}DateOfBirth`);
      const childGender = get(line, `child${n}Gender`).toUpperCase();
      if (!name && !dob && !childGender) continue;
      if (!name) {
        rowErrors.push({
          row: rowNum,
          field: `child${n}Name`,
          message: `child${n}Name is required when other child${n} fields are set`,
        });
      }
      if (dob && !DATE_RE.test(dob)) {
        rowErrors.push({
          row: rowNum,
          field: `child${n}DateOfBirth`,
          message: `child${n}DateOfBirth must be YYYY-MM-DD`,
        });
      }
      if (childGender && !GENDER_SET.has(childGender)) {
        rowErrors.push({
          row: rowNum,
          field: `child${n}Gender`,
          message: invalidEnumMessage(`child${n}Gender`, childGender, GENDER_VALUES),
        });
      }
    }

    for (let n = 1; n <= 3; n += 1) {
      const roleName = get(line, `secondaryRole${n}`);
      const effective = get(line, `secondaryRole${n}EffectiveDate`);
      const end = get(line, `secondaryRole${n}EndDate`);
      if (!roleName && !effective && !end) continue;
      if (!roleName) {
        rowErrors.push({
          row: rowNum,
          field: `secondaryRole${n}`,
          message: `secondaryRole${n} is required when dates are set`,
        });
      }
      if (effective && !DATE_RE.test(effective)) {
        rowErrors.push({
          row: rowNum,
          field: `secondaryRole${n}EffectiveDate`,
          message: `secondaryRole${n}EffectiveDate must be YYYY-MM-DD`,
        });
      }
      if (end && !DATE_RE.test(end)) {
        rowErrors.push({
          row: rowNum,
          field: `secondaryRole${n}EndDate`,
          message: `secondaryRole${n}EndDate must be YYYY-MM-DD`,
        });
      }
      if (effective && end && DATE_RE.test(effective) && DATE_RE.test(end) && end < effective) {
        rowErrors.push({
          row: rowNum,
          field: `secondaryRole${n}EndDate`,
          message: `secondaryRole${n}EndDate must be on or after effective date`,
        });
      }
    }

    if (email && EMAIL_RE.test(email)) seenEmails.add(email);
    errors.push(...rowErrors);

    rows.push({
      row: rowNum,
      fullName,
      email,
      department,
      role,
      staffType,
      employmentStatus: employmentStatus ?? employmentStatusRaw,
      gender,
      firstName,
      lastName,
      dateJoined,
      errors: rowErrors,
    });
  }

  if (table.length < 2 && errors.length === 0) {
    errors.push({ row: 0, message: "File has headers but no data rows" });
  }

  return { rows, errors };
}

/** @deprecated Use previewStaffImportFile */
export function previewStaffImportCsv(
  text: string,
  options: {
    departmentNames: string[];
    designationNames: string[];
    existingEmails: Set<string>;
    existingEmployeeIds: Set<string>;
  },
) {
  return previewStaffImportTable(parseCsvRows(text), options);
}

export async function previewStaffImportFile(
  file: File,
  options: {
    departmentNames: string[];
    designationNames: string[];
    existingEmails: Set<string>;
    existingEmployeeIds: Set<string>;
  },
) {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    return previewStaffImportTable(await parseXlsxRows(file), options);
  }
  return previewStaffImportTable(parseCsvRows(await file.text()), options);
}

function formatExportDate(value?: string | null) {
  if (!value) return "";
  return value.slice(0, 10);
}

/** Export staff records to an .xlsx workbook matching the import template columns. */
export async function exportStaffToExcel(users: UserDetail[]) {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SCOT Campus UMS";

  const sheet = workbook.addWorksheet("Staff", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  const headerRow = sheet.addRow([...STAFF_IMPORT_TEMPLATE_HEADERS]);
  headerRow.height = 24;
  headerRow.alignment = { vertical: "middle", wrapText: true };

  STAFF_IMPORT_TEMPLATE_HEADERS.forEach((header, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.font = { bold: true, color: { argb: "FF0F172A" } };
    const amberRequired = REQUIRED_SET.has(header) && header !== "employeeId";
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: amberRequired ? "FFFDE68A" : "FFE2E8F0" },
    };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FF94A3B8" } },
    };
  });

  for (const user of users) {
    const p = user.personalInfo;
    const s = user.spouse;
    const childrenByOrder = new Map(
      (user.children ?? []).map((child) => [child.order, child]),
    );
    const roles = user.secondaryRoles ?? [];

    const rowMap: Record<string, string> = {
      employeeId: user.employeeId ?? "",
      employmentStatus: STATUS_LABELS[user.status] ?? user.status,
      title: user.title ?? "",
      gender: user.gender ?? "",
      fullName: user.fullName ?? "",
      email: user.email ?? "",
      department: user.department?.name ?? "",
      role: user.role ?? "",
      designation: user.designation ?? "",
      staffType: user.staffType ?? "",
      dateJoined: formatExportDate(user.joinedAt),
      firstName: user.firstName ?? "",
      lastName: user.lastName ?? "",
      nic: user.nic ?? "",
      phone: user.phone ?? "",
      epfName: user.epfName ?? "",
      supervisorId: user.supervisor?.employeeId ?? "",
      workingShift: user.shift?.name ?? "",
      probationEndDate: formatExportDate(user.probationEndDate),
      resignedDate: formatExportDate(user.resignedAt),
      dateOfBirth: formatExportDate(user.dateOfBirth),
      maritalStatus: user.maritalStatus ?? "",
      address: user.address ?? "",
      emergencyContact: user.emergencyContactName ?? "",
      emergencyRelationship: user.emergencyContactRelationship ?? "",
      emergencyPhone: user.emergencyContactPhone ?? "",
      personalEmail: user.personalEmail ?? p?.personalEmail ?? "",
      passportNumber: p?.passportNumber ?? "",
      landline: p?.landline ?? "",
      personalMobile: p?.personalMobile2 ?? "",
      permanentAddress: p?.permanentAddress ?? "",
      temporaryAddress: p?.temporaryAddress ?? "",
      medicalConditions: p?.medicalConditions ?? "",
      allergies: p?.allergies ?? "",
      doctorName: p?.doctorName ?? "",
      doctorPhone: p?.doctorPhone ?? "",
      bankName: p?.bankName ?? "",
      bankAccountNumber: p?.bankAccountNumber ?? "",
      bankBranch: p?.bankBranch ?? "",
      spouseTitle: s?.title ?? "",
      spouseName: s?.name ?? "",
      spouseNic: s?.nic ?? "",
      spouseDateOfBirth: formatExportDate(s?.dateOfBirth),
      spouseMobile: s?.mobile ?? "",
      spouseMobile2: s?.mobile2 ?? "",
      spouseLandline: s?.landline ?? "",
      spouseWorkplace: s?.workplace ?? "",
      spouseDesignation: s?.designation ?? "",
      spouseRelationship: s?.relationship ?? "",
      spouseAddress: s?.address ?? "",
      spouseWorkplaceAddress: s?.workplaceAddress ?? "",
    };

    for (let n = 1; n <= 5; n += 1) {
      const child = childrenByOrder.get(n);
      rowMap[`child${n}Name`] = child?.name ?? "";
      rowMap[`child${n}DateOfBirth`] = formatExportDate(child?.dateOfBirth);
      rowMap[`child${n}Gender`] = child?.gender ?? "";
    }

    for (let n = 1; n <= 3; n += 1) {
      const sr = roles[n - 1];
      rowMap[`secondaryRole${n}`] = sr?.role ?? "";
      rowMap[`secondaryRole${n}EffectiveDate`] = formatExportDate(sr?.effectiveDate);
      rowMap[`secondaryRole${n}EndDate`] = formatExportDate(sr?.endDate);
    }

    sheet.addRow(STAFF_IMPORT_TEMPLATE_HEADERS.map((h) => rowMap[h] ?? ""));
  }

  STAFF_IMPORT_TEMPLATE_HEADERS.forEach((header, index) => {
    sheet.getColumn(index + 1).width = Math.min(28, Math.max(12, header.length + 2));
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `scot-staff-export-${stamp}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Calculate human-readable years of working from joinedAt to today (or resignedAt for exited staff). */
export function computeYearsOfWorking(
  joinedAt?: string | null,
  resignedAt?: string | null,
  inactive = false,
): string {
  if (!joinedAt) return "";
  const start = new Date(joinedAt);
  if (Number.isNaN(start.getTime())) return "";

  const end = inactive && resignedAt ? new Date(resignedAt) : new Date();
  if (Number.isNaN(end.getTime()) || end.getTime() < start.getTime()) {
    return "0 months";
  }

  let years = end.getUTCFullYear() - start.getUTCFullYear();
  let months = end.getUTCMonth() - start.getUTCMonth();
  if (end.getUTCDate() < start.getUTCDate()) {
    months -= 1;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 0) return "0 months";
  if (years === 0 && months === 0) return "< 1 month";

  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? "year" : "years"}`);
  if (months > 0) parts.push(`${months} ${months === 1 ? "month" : "months"}`);
  return parts.join(", ");
}

/** Export staff summary directory to an .xlsx workbook (HR, DI, and Admin & Logistics). */
export async function exportStaffSummaryToExcel(users: UserListItem[]) {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SCOT Campus UMS";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Staff List", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  const columns = [
    { header: "Employee ID", key: "employeeId", width: 16 },
    { header: "Name", key: "name", width: 32 },
    { header: "Department", key: "department", width: 28 },
    { header: "Designation", key: "designation", width: 28 },
    { header: "Status", key: "status", width: 16 },
    { header: "Years of Working", key: "yearsOfWorking", width: 22 },
    { header: "Email", key: "email", width: 34 },
  ];
  sheet.columns = columns;

  const headerRow = sheet.getRow(1);
  headerRow.height = 26;
  headerRow.alignment = { vertical: "middle", horizontal: "left" };
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF071B3C" },
    };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FF071B3C" } },
    };
  });

  users.forEach((user, index) => {
    const inactive = isInactiveStaff(user);
    const row = sheet.addRow({
      employeeId: user.employeeId ?? "",
      name: user.fullName?.trim() || formatStaffCardName(user),
      department: user.department?.name ?? "Unassigned",
      designation: user.designation ?? "",
      status: STATUS_LABELS[user.status] ?? user.status,
      yearsOfWorking: computeYearsOfWorking(user.joinedAt, user.resignedAt, inactive),
      email: user.email ?? "",
    });
    row.height = 21;
    row.alignment = { vertical: "middle" };
    if (index % 2 === 1) {
      row.eachCell((cell) => {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
      });
    }
    row.eachCell((cell) => {
      cell.border = {
        bottom: { style: "hair", color: { argb: "FFE2E8F0" } },
      };
    });
  });

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, users.length + 1), column: columns.length },
  };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `scot-staff-list-${stamp}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
