import { SYSTEM_ADMIN_EMAIL_SET } from "@/lib/system-admins";
import type {
  EmploymentStatus,
  Gender,
  MaritalStatus,
  Role,
  StaffType,
  Title,
} from "@/lib/users";

export const STAFF_IMPORT_REQUIRED_HEADERS = [
  "employeeId",
  "title",
  "gender",
  "fullName",
  "email",
  "department",
  "role",
  "designation",
  "staffType",
  "employmentStatus",
] as const;

export const STAFF_IMPORT_OPTIONAL_HEADERS = [
  "firstName",
  "lastName",
  "phone",
  "personalEmail",
  "epfName",
  "dateJoined",
  "resignedDate",
  "dateOfBirth",
  "nic",
  "address",
  "maritalStatus",
  "emergencyContact",
  "emergencyRelationship",
  "emergencyPhone",
  "passportNumber",
  "landline",
  "personalMobile2",
  "permanentAddress",
  "temporaryAddress",
  "medicalConditions",
  "allergies",
  "doctorName",
  "doctorPhone",
  "bankName",
  "bankAccountNumber",
  "bankBranch",
  "spouseName",
  "spouseNic",
  "spouseDateOfBirth",
  "spouseMobile",
  "spouseWorkplace",
  "spouseDesignation",
  "spouseRelationship",
  "spouseWorkplaceAddress",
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
export const ROLE_VALUES: Role[] = ["CEO", "COO", "CFO", "CAO", "HOD", "EMPLOYEE"];
const ADMIN_ROLE_VALUES = new Set(["HR", "DI", "ADMIN_LOGISTICS"]);
export const STAFF_TYPE_VALUES: StaffType[] = ["ACADEMIC", "NON_ACADEMIC"];
export const GENDER_VALUES: Gender[] = ["MALE", "FEMALE", "OTHER"];
export const MARITAL_VALUES: MaritalStatus[] = [
  "SINGLE",
  "MARRIED",
  "DIVORCED",
  "WIDOWED",
  "OTHER",
];
export const EMPLOYMENT_STATUS_VALUES: EmploymentStatus[] = [
  "PERMANENT",
  "PROBATION",
  "CONTRACT",
  "ACTIVE",
  "ON_LEAVE",
  "RESIGNED",
  "TERMINATED",
];
export const TITLE_VALUES: Title[] = ["MR", "MRS", "MS", "MISS", "DR", "PROF"];

const ROLE_SET = new Set<string>(ROLE_VALUES);
const STAFF_TYPE_SET = new Set<string>(STAFF_TYPE_VALUES);
const GENDER_SET = new Set<string>(GENDER_VALUES);
const MARITAL_SET = new Set<string>(MARITAL_VALUES);
const EMPLOYMENT_SET = new Set<string>(EMPLOYMENT_STATUS_VALUES);
const TITLE_SET = new Set<string>(TITLE_VALUES);
const REQUIRED_SET = new Set<string>(STAFF_IMPORT_REQUIRED_HEADERS);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const HEADER_ALIASES: Record<string, string> = {
  emergencyName: "emergencyContact",
  emergencyRelation: "emergencyRelationship",
  resignedAt: "resignedDate",
  spousePhone: "spouseMobile",
};

function invalidEnumMessage(field: string, value: string, allowed: string[]) {
  return `Invalid ${field} "${value}". Allowed values: ${allowed.join(", ")}`;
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

function resolveHeaderName(raw: string): string {
  const trimmed = raw.trim();
  return HEADER_ALIASES[trimmed] ?? trimmed;
}

/**
 * Download .xlsx template with all Add Staff fields.
 * Required value headers: amber fill + bold. Optional (incl. employeeId): gray.
 * Dropdown lists on a veryHidden sheet.
 */
export async function downloadStaffImportTemplate(options: {
  departmentNames: string[];
  designationNames: string[];
}) {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SCOT Campus ERP";

  const sheet = workbook.addWorksheet("Staff", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  const headerRow = sheet.addRow([...STAFF_IMPORT_TEMPLATE_HEADERS]);
  headerRow.height = 24;
  headerRow.alignment = { vertical: "middle", wrapText: true };

  STAFF_IMPORT_TEMPLATE_HEADERS.forEach((header, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.font = { bold: true, color: { argb: "FF0F172A" } };
    // employeeId stays in the template but is optional (auto-assigned when blank) → gray.
    const amberRequired = REQUIRED_SET.has(header) && header !== "employeeId";
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: {
        argb: amberRequired ? "FFFDE68A" : "FFE2E8F0",
      },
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
  const sampleDept = depts.includes("ME") ? "ME" : depts[0]!;
  const sampleDesignation = designations.includes("Lecturer - Grade II")
    ? "Lecturer - Grade II"
    : designations[0]!;

  // One sample row aligned to the new column order.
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
    employmentStatus: "PERMANENT",
    firstName: "Kasun",
    lastName: "Rathnayake",
    phone: "+94 77 000 0000",
    dateJoined: "2024-01-15",
    dateOfBirth: "1994-06-09",
    maritalStatus: "SINGLE",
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
  writeListColumn(6, EMPLOYMENT_STATUS_VALUES);
  writeListColumn(7, TITLE_VALUES);
  writeListColumn(8, designations);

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
  addListValidation("employmentStatus", 6, EMPLOYMENT_STATUS_VALUES.length, false);
  addListValidation("title", 7, TITLE_VALUES.length, false);
  addListValidation("designation", 8, designations.length, false);
  for (let n = 1; n <= 5; n += 1) {
    addListValidation(`child${n}Gender`, 4, GENDER_VALUES.length, true);
  }

  STAFF_IMPORT_TEMPLATE_HEADERS.forEach((header, index) => {
    sheet.getColumn(index + 1).width = Math.min(28, Math.max(12, header.length + 2));
  });

  workbook.views = [
    { x: 0, y: 0, width: 12000, height: 8000, firstSheet: 0, activeTab: 0 },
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
    if (name) headerIndex.set(name, index);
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
    const role = get(line, "role").toUpperCase();
    const staffType = get(line, "staffType").toUpperCase();
    const employmentStatus = get(line, "employmentStatus").toUpperCase();
    const gender = get(line, "gender").toUpperCase();
    const employeeId = get(line, "employeeId");
    const firstName = get(line, "firstName");
    const lastName = get(line, "lastName");
    const dateJoined = get(line, "dateJoined");
    const title = get(line, "title").toUpperCase();
    const designation = get(line, "designation").replace(/\s+/g, " ").trim();
    const maritalStatus = get(line, "maritalStatus").toUpperCase();
    const personalEmail = get(line, "personalEmail").toLowerCase();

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
    } else if (!designationLookup.has(designation.toLowerCase())) {
      rowErrors.push({
        row: rowNum,
        field: "designation",
        message: `Unknown designation "${designation}". Use a value from the designation dropdown.`,
      });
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
    } else if (!deptLookup.has(department.toLowerCase())) {
      rowErrors.push({
        row: rowNum,
        field: "department",
        message: `Unknown department "${department}". Use a name from the department dropdown.`,
      });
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

    if (!employmentStatus) {
      rowErrors.push({
        row: rowNum,
        field: "employmentStatus",
        message: "employmentStatus is required",
      });
    } else if (!EMPLOYMENT_SET.has(employmentStatus)) {
      rowErrors.push({
        row: rowNum,
        field: "employmentStatus",
        message: invalidEnumMessage(
          "employmentStatus",
          employmentStatus,
          EMPLOYMENT_STATUS_VALUES,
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
    if (personalEmail && !EMAIL_RE.test(personalEmail)) {
      rowErrors.push({
        row: rowNum,
        field: "personalEmail",
        message: "personalEmail is invalid",
      });
    }

    for (const field of [
      "dateJoined",
      "resignedDate",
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
      if (!/^\d+$/.test(employeeId)) {
        rowErrors.push({
          row: rowNum,
          field: "employeeId",
          message: "employeeId must contain numbers only",
        });
      } else if (options.existingEmployeeIds.has(employeeId)) {
        rowErrors.push({
          row: rowNum,
          field: "employeeId",
          message: `Staff ID already exists: ${employeeId}`,
        });
      } else if (seenEmployeeIds.has(employeeId)) {
        rowErrors.push({
          row: rowNum,
          field: "employeeId",
          message: `Duplicate Staff ID in file: ${employeeId}`,
        });
      } else seenEmployeeIds.add(employeeId);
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
      employmentStatus,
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
