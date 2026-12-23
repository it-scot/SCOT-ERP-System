import {
  EmploymentStatus,
  Gender,
  MaritalStatus,
  Role,
  StaffType,
  Title,
} from '@prisma/client';
import ExcelJS from 'exceljs';
import {
  allowsEitherStaffIdFormat,
  staffIdMatchesStatus,
  usesTemporaryStaffId,
} from './staff-id.util';

/** Required columns first, then optional — matches Excel template order. */
export const STAFF_IMPORT_REQUIRED_HEADERS = [
  'employeeId',
  'employmentStatus',
  'title',
  'gender',
  'fullName',
  'email',
  'department',
  'role',
  'designation',
  'staffType',
  'dateJoined',
] as const;

export const STAFF_IMPORT_OPTIONAL_HEADERS = [
  'firstName',
  'lastName',
  'nic',
  'phone',
  'epfName',
  /** Staff ID of the supervisor (not CUID). Blank → auto-link to department HOD. */
  'supervisorId',
  /** Working shift name (optional; blank → default shift). */
  'workingShift',
  'probationEndDate',
  'resignedDate',
  'dateOfBirth',
  'maritalStatus',
  'address',
  'emergencyContact',
  'emergencyRelationship',
  'emergencyPhone',
  'personalEmail',
  'passportNumber',
  'landline',
  'personalMobile',
  'permanentAddress',
  'temporaryAddress',
  'medicalConditions',
  'allergies',
  'doctorName',
  'doctorPhone',
  'bankName',
  'bankAccountNumber',
  'bankBranch',
  'spouseTitle',
  'spouseName',
  'spouseNic',
  'spouseDateOfBirth',
  'spouseMobile',
  'spouseMobile2',
  'spouseLandline',
  'spouseWorkplace',
  'spouseDesignation',
  'spouseRelationship',
  'spouseAddress',
  'spouseWorkplaceAddress',
  'child1Name',
  'child1DateOfBirth',
  'child1Gender',
  'child2Name',
  'child2DateOfBirth',
  'child2Gender',
  'child3Name',
  'child3DateOfBirth',
  'child3Gender',
  'child4Name',
  'child4DateOfBirth',
  'child4Gender',
  'child5Name',
  'child5DateOfBirth',
  'child5Gender',
  'secondaryRole1',
  'secondaryRole1EffectiveDate',
  'secondaryRole1EndDate',
  'secondaryRole2',
  'secondaryRole2EffectiveDate',
  'secondaryRole2EndDate',
  'secondaryRole3',
  'secondaryRole3EffectiveDate',
  'secondaryRole3EndDate',
] as const;

export const STAFF_IMPORT_HEADERS = [
  ...STAFF_IMPORT_REQUIRED_HEADERS,
  ...STAFF_IMPORT_OPTIONAL_HEADERS,
] as const;

export type StaffImportHeader = (typeof STAFF_IMPORT_HEADERS)[number];

export type StaffImportRowError = {
  row: number;
  field?: string;
  message: string;
};

export type ParsedStaffImportChild = {
  name: string;
  dateOfBirth?: string;
  gender?: Gender;
  order: number;
};

export type ParsedStaffImportSecondaryRole = {
  role: string;
  effectiveDate?: string;
  endDate?: string;
};

export type ParsedStaffImportRow = {
  row: number;
  employeeId?: string;
  title: Title;
  fullName: string;
  firstName?: string;
  lastName?: string;
  email: string;
  personalEmail?: string;
  phone?: string;
  department: string;
  role: Role;
  staffType: StaffType;
  status: EmploymentStatus;
  designation: string;
  epfName?: string;
  /** Supervisor Staff ID from the sheet (resolved to user CUID on import). */
  supervisorStaffId?: string;
  /** Working shift name from the sheet (optional; resolved to Shift ID on import). */
  workingShift?: string;
  gender: Gender;
  dateJoined: string;
  probationEndDate?: string;
  resignedDate?: string;
  dateOfBirth?: string;
  nic?: string;
  address?: string;
  maritalStatus?: MaritalStatus;
  emergencyContact?: string;
  emergencyRelationship?: string;
  emergencyPhone?: string;
  passportNumber?: string;
  landline?: string;
  personalMobile?: string;
  permanentAddress?: string;
  temporaryAddress?: string;
  medicalConditions?: string;
  allergies?: string;
  doctorName?: string;
  doctorPhone?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankBranch?: string;
  spouseTitle?: Title;
  spouseName?: string;
  spouseNic?: string;
  spouseDateOfBirth?: string;
  spouseMobile?: string;
  spouseMobile2?: string;
  spouseLandline?: string;
  spouseWorkplace?: string;
  spouseDesignation?: string;
  spouseRelationship?: string;
  spouseAddress?: string;
  spouseWorkplaceAddress?: string;
  children: ParsedStaffImportChild[];
  secondaryRoles: ParsedStaffImportSecondaryRole[];
};

/** Staff-assignable roles only (HR / DI / Admin & Logistics are system admins). */
export const ROLE_VALUES: Role[] = [
  Role.CEO,
  Role.COO,
  Role.CFO,
  Role.CAO,
  Role.HOD,
  Role.DEPUTY_HOD,
  Role.EMPLOYEE,
];

const ADMIN_ROLE_VALUES = new Set<string>(['HR', 'DI', 'ADMIN_LOGISTICS']);
export const STAFF_TYPE_VALUES = Object.values(StaffType);
export const GENDER_VALUES = Object.values(Gender);
/** Matches staff form — no OTHER. */
export const MARITAL_VALUES: MaritalStatus[] = [
  MaritalStatus.SINGLE,
  MaritalStatus.MARRIED,
  MaritalStatus.DIVORCED,
  MaritalStatus.WIDOWED,
];
/** Matches staff form — no ACTIVE / ON_LEAVE. PROBATION displays as Probationary. */
export const EMPLOYMENT_STATUS_VALUES: EmploymentStatus[] = [
  EmploymentStatus.PERMANENT,
  EmploymentStatus.PROBATION,
  EmploymentStatus.CONTRACT,
  EmploymentStatus.INTERN,
  EmploymentStatus.TRAINEE,
  EmploymentStatus.RESIGNED,
  EmploymentStatus.TERMINATED,
  EmploymentStatus.DISMISSED,
];

/** Display labels for Excel dropdowns (keep in sync with frontend STATUS_LABELS). */
export const EMPLOYMENT_STATUS_LABELS: Record<EmploymentStatus, string> = {
  [EmploymentStatus.PERMANENT]: 'Permanent',
  [EmploymentStatus.PROBATION]: 'Probationary',
  [EmploymentStatus.CONTRACT]: 'Contract',
  [EmploymentStatus.INTERN]: 'Intern',
  [EmploymentStatus.TRAINEE]: 'Trainee',
  [EmploymentStatus.ACTIVE]: 'Active',
  [EmploymentStatus.ON_LEAVE]: 'On Leave',
  [EmploymentStatus.RESIGNED]: 'Resigned',
  [EmploymentStatus.TERMINATED]: 'Terminated',
  [EmploymentStatus.DISMISSED]: 'Dismissed',
};

/** Legacy department names accepted on import. */
const DEPARTMENT_ALIASES: Record<string, string> = {
  business: 'School of Business Management',
  'business management': 'School of Business Management',
};

/** Legacy designation names accepted on import. */
const DESIGNATION_ALIASES: Record<string, string> = {
  'intern-front office': 'Front Office (Intern)',
  'junior front office executive': 'Front Office Junior Executive',
  'junior qa executive': 'QA Junior Executive',
  'junior student support executive': 'Student Support Junior Executive',
  'head of': 'Manager',
  'head of business management': 'Manager',
  'head of business studies': 'Manager',
  'head of mechanical engineering': 'Manager',
  'lecturer — mechanical engineering': 'Lecturer - Grade II',
  'lecturer - mechanical engineering': 'Lecturer - Grade II',
  'front office executive': 'Front Office Executive',
};

/**
 * Map import text to EmploymentStatus.
 * Accepts enum codes and labels (Probation / Probationary → PROBATION).
 */
export function parseEmploymentStatus(raw: string): EmploymentStatus | null {
  const key = raw
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  const aliases: Record<string, EmploymentStatus> = {
    PERMANENT: EmploymentStatus.PERMANENT,
    PROBATION: EmploymentStatus.PROBATION,
    PROBATIONARY: EmploymentStatus.PROBATION,
    CONTRACT: EmploymentStatus.CONTRACT,
    INTERN: EmploymentStatus.INTERN,
    TRAINEE: EmploymentStatus.TRAINEE,
    ACTIVE: EmploymentStatus.ACTIVE,
    ON_LEAVE: EmploymentStatus.ON_LEAVE,
    ONLEAVE: EmploymentStatus.ON_LEAVE,
    RESIGNED: EmploymentStatus.RESIGNED,
    TERMINATED: EmploymentStatus.TERMINATED,
    DISMISSED: EmploymentStatus.DISMISSED,
  };
  return aliases[key] ?? null;
}

function normalizeRoleToken(raw: string) {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
}

export const TITLE_VALUES = Object.values(Title);
export const SPOUSE_TITLE_VALUES: Title[] = [
  Title.MR,
  Title.MRS,
  Title.MS,
  Title.MISS,
  Title.DR,
  Title.REV,
];
/** Sri Lankan banks (A–Z) — keep in sync with frontend/lib/sri-lanka-banks.ts */
export const BANK_VALUES = [
  'Amana Bank',
  'Bank of Ceylon',
  'Cargills Bank',
  'Commercial Bank',
  'DFCC Bank',
  'Hatton National Bank',
  'National Development Bank',
  'National Savings Bank',
  'Nations Trust Bank',
  'Pan Asia Bank',
  "People's Bank",
  'Sampath Bank',
  'Seylan Bank',
  'Union Bank',
] as const;

const ROLE_SET = new Set<string>(ROLE_VALUES.map(String));
const STAFF_TYPE_SET = new Set<string>(STAFF_TYPE_VALUES);
const GENDER_SET = new Set<string>(GENDER_VALUES);
const MARITAL_SET = new Set<string>(MARITAL_VALUES);
const TITLE_SET = new Set<string>(TITLE_VALUES);
const SPOUSE_TITLE_SET = new Set<string>(SPOUSE_TITLE_VALUES);
const BANK_LOOKUP = new Map(
  BANK_VALUES.map((name) => [name.toLowerCase(), name] as const),
);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Legacy header aliases → canonical column name. */
const HEADER_ALIASES: Record<string, StaffImportHeader> = {
  emergencyName: 'emergencyContact',
  emergencyRelation: 'emergencyRelationship',
  resignedAt: 'resignedDate',
  resignedTerminatedDate: 'resignedDate',
  employmentStatus: 'employmentStatus',
  officialPhone: 'phone',
  personalMobile2: 'personalMobile',
  spousePhone: 'spouseMobile',
  spouseMobile1: 'spouseMobile',
  'Supervisor ID': 'supervisorId',
  supervisorStaffId: 'supervisorId',
  supervisorEmployeeId: 'supervisorId',
};

const STAFF_ID_RE = /^(\d+|T\d+)$/i;

/** Google Form / Sheet export columns that must never map or error. */
function isIgnoredImportHeader(name: string) {
  return name.trim().toLowerCase() === 'timestamp';
}

export function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      continue;
    }
    if (char === ',') {
      cells.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  cells.push(current);
  return cells.map((c) => c.trim());
}

export function parseCsvRows(text: string): string[][] {
  const normalized = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
  return normalized
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map(splitCsvLine);
}

export async function parseXlsxRows(buffer: Buffer): Promise<string[][]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  const sheet =
    workbook.getWorksheet('Staff') ??
    workbook.worksheets.find((ws) => !ws.name.startsWith('_')) ??
    workbook.worksheets[0];
  if (!sheet) return [];

  const table: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values = row.values as Array<
      string | number | Date | null | undefined
    >;
    const cells: string[] = [];
    for (let i = 1; i < values.length; i += 1) {
      cells.push(cellToString(values[i]));
    }
    if (cells.some((c) => c.length > 0)) table.push(cells);
  });
  return table;
}

function cellToString(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, '0');
    const d = String(value.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof value === 'object' && value !== null && 'text' in value) {
    return String((value as { text: string }).text ?? '').trim();
  }
  if (typeof value === 'object' && value !== null && 'result' in value) {
    return cellToString(value.result);
  }
  return String(value).trim();
}

function invalidEnumMessage(
  field: string,
  value: string,
  allowed: string[],
): string {
  return `Invalid ${field} "${value}". Allowed values: ${allowed.join(', ')}`;
}

function requireDate(
  value: string,
  field: string,
  row: number,
  errors: StaffImportRowError[],
  required: boolean,
): string | undefined {
  if (!value) {
    if (required) {
      errors.push({ row, field, message: `${field} is required (YYYY-MM-DD)` });
    }
    return undefined;
  }
  if (!DATE_RE.test(value)) {
    errors.push({ row, field, message: `${field} must be YYYY-MM-DD` });
    return undefined;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) {
    errors.push({ row, field, message: `${field} is not a valid date` });
    return undefined;
  }
  return value;
}

function optionalEnum<T extends string>(
  value: string,
  allowed: Set<string>,
  allowedList: string[],
  field: string,
  row: number,
  errors: StaffImportRowError[],
): T | undefined {
  if (!value) return undefined;
  const upper = value.toUpperCase();
  if (!allowed.has(upper)) {
    errors.push({
      row,
      field,
      message: invalidEnumMessage(field, value, allowedList),
    });
    return undefined;
  }
  return upper as T;
}

function resolveHeaderName(raw: string): string {
  const trimmed = raw.trim();
  return HEADER_ALIASES[trimmed] ?? trimmed;
}

export function parseAndValidateStaffTable(
  table: string[][],
  options: {
    departmentNames: string[];
    designationNames: string[];
    existingEmails: Set<string>;
    existingEmployeeIds: Set<string>;
    reservedEmails?: string[];
  },
): { rows: ParsedStaffImportRow[]; errors: StaffImportRowError[] } {
  const errors: StaffImportRowError[] = [];

  if (table.length === 0) {
    return { rows: [], errors: [{ row: 0, message: 'Import file is empty' }] };
  }

  const headerCells = table[0].map((h) => resolveHeaderName(h));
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

  if (errors.length > 0) {
    return { rows: [], errors };
  }

  const deptLookup = new Map(
    options.departmentNames.map((name) => [name.trim().toLowerCase(), name]),
  );
  const designationLookup = new Map(
    options.designationNames.map((name) => [name.trim().toLowerCase(), name]),
  );
  const reservedEmails = new Set(
    (options.reservedEmails ?? []).map((email) => email.trim().toLowerCase()),
  );
  const seenEmails = new Set<string>();
  const seenEmployeeIds = new Set<string>();
  const rows: ParsedStaffImportRow[] = [];

  const getCell = (line: string[], key: string) => {
    const idx = headerIndex.get(key);
    return idx === undefined ? '' : (line[idx] ?? '').trim();
  };

  for (let i = 1; i < table.length; i += 1) {
    const line = table[i];
    const rowNum = i + 1;
    if (line.every((value) => !String(value ?? '').trim())) continue;

    const fullName = getCell(line, 'fullName');
    const emailRaw = getCell(line, 'email').toLowerCase();
    const departmentRaw = getCell(line, 'department');
    const roleRaw = normalizeRoleToken(getCell(line, 'role'));
    const staffTypeRaw = getCell(line, 'staffType').toUpperCase();
    const employmentRaw = getCell(line, 'employmentStatus');
    const genderRaw = getCell(line, 'gender').toUpperCase();
    const employeeIdRaw = getCell(line, 'employeeId');
    const firstName = getCell(line, 'firstName');
    const lastName = getCell(line, 'lastName');

    const titleRaw = getCell(line, 'title').toUpperCase();
    let title: Title | undefined;
    if (!titleRaw) {
      errors.push({
        row: rowNum,
        field: 'title',
        message: 'title is required',
      });
    } else if (!TITLE_SET.has(titleRaw)) {
      errors.push({
        row: rowNum,
        field: 'title',
        message: invalidEnumMessage('title', titleRaw, TITLE_VALUES),
      });
    } else {
      title = titleRaw as Title;
    }

    if (!fullName) {
      errors.push({
        row: rowNum,
        field: 'fullName',
        message: 'fullName is required',
      });
    }
    if (!emailRaw) {
      errors.push({
        row: rowNum,
        field: 'email',
        message: 'email is required',
      });
    } else if (!EMAIL_RE.test(emailRaw)) {
      errors.push({ row: rowNum, field: 'email', message: 'email is invalid' });
    } else if (reservedEmails.has(emailRaw)) {
      errors.push({
        row: rowNum,
        field: 'email',
        message: `${emailRaw} is a reserved administrator login and cannot be imported as staff`,
      });
    } else if (options.existingEmails.has(emailRaw)) {
      errors.push({
        row: rowNum,
        field: 'email',
        message: `Email already exists: ${emailRaw}`,
      });
    } else if (seenEmails.has(emailRaw)) {
      errors.push({
        row: rowNum,
        field: 'email',
        message: `Duplicate email in file: ${emailRaw}`,
      });
    }

    const deptKey = departmentRaw.toLowerCase();
    const aliasedDept = DEPARTMENT_ALIASES[deptKey];
    const matchedDept =
      deptLookup.get(deptKey) ??
      (aliasedDept ? deptLookup.get(aliasedDept.toLowerCase()) : undefined);
    if (!departmentRaw) {
      errors.push({
        row: rowNum,
        field: 'department',
        message: 'department is required',
      });
    } else if (!matchedDept) {
      errors.push({
        row: rowNum,
        field: 'department',
        message: `Unknown department "${departmentRaw}". Use a name from the department dropdown.`,
      });
    }

    if (!roleRaw) {
      errors.push({ row: rowNum, field: 'role', message: 'role is required' });
    } else if (ADMIN_ROLE_VALUES.has(roleRaw)) {
      errors.push({
        row: rowNum,
        field: 'role',
        message: `${roleRaw} is an administrator role and cannot be assigned to staff`,
      });
    } else if (!ROLE_SET.has(roleRaw)) {
      errors.push({
        row: rowNum,
        field: 'role',
        message: invalidEnumMessage('role', roleRaw, ROLE_VALUES),
      });
    }

    const designationRaw = getCell(line, 'designation')
      .replace(/\s+/g, ' ')
      .trim();
    let designation: string | undefined;
    if (!designationRaw) {
      errors.push({
        row: rowNum,
        field: 'designation',
        message: 'designation is required',
      });
    } else {
      const designationKey = designationRaw.toLowerCase();
      const aliased = DESIGNATION_ALIASES[designationKey];
      const matched =
        designationLookup.get(designationKey) ??
        (aliased ? designationLookup.get(aliased.toLowerCase()) : undefined);
      if (!matched) {
        errors.push({
          row: rowNum,
          field: 'designation',
          message: `Unknown designation "${designationRaw}". Use a value from the designation dropdown.`,
        });
      } else {
        designation = matched;
      }
    }

    if (!staffTypeRaw) {
      errors.push({
        row: rowNum,
        field: 'staffType',
        message: 'staffType is required',
      });
    } else if (!STAFF_TYPE_SET.has(staffTypeRaw)) {
      errors.push({
        row: rowNum,
        field: 'staffType',
        message: invalidEnumMessage(
          'staffType',
          staffTypeRaw,
          STAFF_TYPE_VALUES,
        ),
      });
    }

    let status: EmploymentStatus | undefined;
    const parsedStatus = parseEmploymentStatus(employmentRaw);
    if (!employmentRaw) {
      errors.push({
        row: rowNum,
        field: 'employmentStatus',
        message: 'employmentStatus is required',
      });
    } else if (
      !parsedStatus ||
      !EMPLOYMENT_STATUS_VALUES.includes(parsedStatus)
    ) {
      errors.push({
        row: rowNum,
        field: 'employmentStatus',
        message: invalidEnumMessage(
          'employmentStatus',
          employmentRaw,
          EMPLOYMENT_STATUS_VALUES.map(
            (value) => EMPLOYMENT_STATUS_LABELS[value],
          ),
        ),
      });
    } else {
      status = parsedStatus;
    }

    let gender: Gender | undefined;
    if (!genderRaw) {
      errors.push({
        row: rowNum,
        field: 'gender',
        message: 'gender is required',
      });
    } else if (!GENDER_SET.has(genderRaw)) {
      errors.push({
        row: rowNum,
        field: 'gender',
        message: invalidEnumMessage('gender', genderRaw, GENDER_VALUES),
      });
    } else {
      gender = genderRaw as Gender;
    }

    if (employeeIdRaw) {
      const normalizedId = employeeIdRaw.trim().toUpperCase();
      const idOk =
        parsedStatus != null
          ? staffIdMatchesStatus(normalizedId, parsedStatus)
          : /^(\d+|T\d+)$/.test(normalizedId);
      if (!idOk) {
        errors.push({
          row: rowNum,
          field: 'employeeId',
          message:
            parsedStatus != null && usesTemporaryStaffId(parsedStatus)
              ? 'employeeId must look like T1, T2, T11 for Intern / Trainee / Contract'
              : parsedStatus != null && allowsEitherStaffIdFormat(parsedStatus)
                ? 'employeeId must be digits (56) or temporary T# (T1) for Resigned / Terminated / Dismissed'
                : 'employeeId must contain numbers only for this employment status',
        });
      } else if (options.existingEmployeeIds.has(normalizedId)) {
        errors.push({
          row: rowNum,
          field: 'employeeId',
          message: `Staff ID already exists: ${normalizedId}`,
        });
      } else if (seenEmployeeIds.has(normalizedId)) {
        errors.push({
          row: rowNum,
          field: 'employeeId',
          message: `Duplicate Staff ID in file: ${normalizedId}`,
        });
      } else {
        seenEmployeeIds.add(normalizedId);
      }
    }
    const maritalStatus = optionalEnum<MaritalStatus>(
      getCell(line, 'maritalStatus'),
      MARITAL_SET,
      MARITAL_VALUES,
      'maritalStatus',
      rowNum,
      errors,
    );
    const spouseTitle = optionalEnum<Title>(
      getCell(line, 'spouseTitle'),
      SPOUSE_TITLE_SET,
      SPOUSE_TITLE_VALUES,
      'spouseTitle',
      rowNum,
      errors,
    );

    const dateJoined = requireDate(
      getCell(line, 'dateJoined'),
      'dateJoined',
      rowNum,
      errors,
      true,
    );
    const probationEndDate = requireDate(
      getCell(line, 'probationEndDate'),
      'probationEndDate',
      rowNum,
      errors,
      false,
    );
    const resignedDate = requireDate(
      getCell(line, 'resignedDate'),
      'resignedDate',
      rowNum,
      errors,
      false,
    );
    const dateOfBirth = requireDate(
      getCell(line, 'dateOfBirth'),
      'dateOfBirth',
      rowNum,
      errors,
      false,
    );
    const spouseDateOfBirth = requireDate(
      getCell(line, 'spouseDateOfBirth'),
      'spouseDateOfBirth',
      rowNum,
      errors,
      false,
    );

    const personalEmail = getCell(line, 'personalEmail').toLowerCase();
    if (personalEmail && !EMAIL_RE.test(personalEmail)) {
      errors.push({
        row: rowNum,
        field: 'personalEmail',
        message: 'personalEmail is invalid',
      });
    }

    const bankNameRaw = getCell(line, 'bankName');
    let bankName: string | undefined;
    if (bankNameRaw) {
      const matchedBank = BANK_LOOKUP.get(bankNameRaw.toLowerCase());
      if (!matchedBank) {
        errors.push({
          row: rowNum,
          field: 'bankName',
          message: invalidEnumMessage('bankName', bankNameRaw, [
            ...BANK_VALUES,
          ]),
        });
      } else {
        bankName = matchedBank;
      }
    }

    const children: ParsedStaffImportChild[] = [];
    for (let n = 1; n <= 5; n += 1) {
      const name = getCell(line, `child${n}Name`);
      const dob = getCell(line, `child${n}DateOfBirth`);
      const genderCell = getCell(line, `child${n}Gender`).toUpperCase();
      if (!name && !dob && !genderCell) continue;
      if (!name) {
        errors.push({
          row: rowNum,
          field: `child${n}Name`,
          message: `child${n}Name is required when other child${n} fields are set`,
        });
        continue;
      }
      const childDob = requireDate(
        dob,
        `child${n}DateOfBirth`,
        rowNum,
        errors,
        false,
      );
      let childGender: Gender | undefined;
      if (genderCell) {
        if (!GENDER_SET.has(genderCell)) {
          errors.push({
            row: rowNum,
            field: `child${n}Gender`,
            message: invalidEnumMessage(
              `child${n}Gender`,
              genderCell,
              GENDER_VALUES,
            ),
          });
        } else {
          childGender = genderCell as Gender;
        }
      }
      children.push({
        name,
        dateOfBirth: childDob,
        gender: childGender,
        order: n,
      });
    }

    const secondaryRoles: ParsedStaffImportSecondaryRole[] = [];
    for (let n = 1; n <= 3; n += 1) {
      const role = getCell(line, `secondaryRole${n}`);
      const effective = getCell(line, `secondaryRole${n}EffectiveDate`);
      const end = getCell(line, `secondaryRole${n}EndDate`);
      if (!role && !effective && !end) continue;
      if (!role) {
        errors.push({
          row: rowNum,
          field: `secondaryRole${n}`,
          message: `secondaryRole${n} is required when dates are set`,
        });
        continue;
      }
      const effectiveDate = requireDate(
        effective,
        `secondaryRole${n}EffectiveDate`,
        rowNum,
        errors,
        false,
      );
      const endDate = requireDate(
        end,
        `secondaryRole${n}EndDate`,
        rowNum,
        errors,
        false,
      );
      if (effectiveDate && endDate && endDate < effectiveDate) {
        errors.push({
          row: rowNum,
          field: `secondaryRole${n}EndDate`,
          message: `secondaryRole${n}EndDate must be on or after effective date`,
        });
      }
      secondaryRoles.push({ role, effectiveDate, endDate });
    }

    const supervisorRaw = getCell(line, 'supervisorId');
    let supervisorStaffId: string | undefined;
    if (supervisorRaw) {
      const normalizedSupervisor = supervisorRaw.trim().toUpperCase();
      if (!STAFF_ID_RE.test(normalizedSupervisor)) {
        errors.push({
          row: rowNum,
          field: 'supervisorId',
          message:
            'supervisorId must be a Staff ID (digits like 56, or temporary T# like T1)',
        });
      } else {
        supervisorStaffId = normalizedSupervisor;
        const ownId = employeeIdRaw ? employeeIdRaw.trim().toUpperCase() : '';
        if (ownId && supervisorStaffId === ownId) {
          errors.push({
            row: rowNum,
            field: 'supervisorId',
            message: 'supervisorId cannot be the same as employeeId',
          });
        }
      }
    }

    if (emailRaw && EMAIL_RE.test(emailRaw)) seenEmails.add(emailRaw);

    const rowHadErrors = errors.some((e) => e.row === rowNum);
    if (rowHadErrors || !dateJoined) continue;

    rows.push({
      row: rowNum,
      employeeId: employeeIdRaw
        ? employeeIdRaw.trim().toUpperCase()
        : undefined,
      title: title!,
      fullName,
      firstName: firstName || undefined,
      lastName: lastName || undefined,
      email: emailRaw,
      personalEmail: personalEmail || undefined,
      phone: getCell(line, 'phone') || undefined,
      department: matchedDept!,
      role: roleRaw as Role,
      staffType: staffTypeRaw as StaffType,
      status: status!,
      designation: designation!,
      epfName: getCell(line, 'epfName') || undefined,
      supervisorStaffId,
      workingShift: getCell(line, 'workingShift') || undefined,
      gender: gender!,
      dateJoined,
      probationEndDate,
      resignedDate,
      dateOfBirth,
      nic: getCell(line, 'nic') || undefined,
      address: getCell(line, 'address') || undefined,
      maritalStatus,
      emergencyContact: getCell(line, 'emergencyContact') || undefined,
      emergencyRelationship:
        getCell(line, 'emergencyRelationship') || undefined,
      emergencyPhone: getCell(line, 'emergencyPhone') || undefined,
      passportNumber: getCell(line, 'passportNumber') || undefined,
      landline: getCell(line, 'landline') || undefined,
      personalMobile: getCell(line, 'personalMobile') || undefined,
      permanentAddress: getCell(line, 'permanentAddress') || undefined,
      temporaryAddress: getCell(line, 'temporaryAddress') || undefined,
      medicalConditions: getCell(line, 'medicalConditions') || undefined,
      allergies: getCell(line, 'allergies') || undefined,
      doctorName: getCell(line, 'doctorName') || undefined,
      doctorPhone: getCell(line, 'doctorPhone') || undefined,
      bankName,
      bankAccountNumber: getCell(line, 'bankAccountNumber') || undefined,
      bankBranch: getCell(line, 'bankBranch') || undefined,
      spouseTitle,
      spouseName: getCell(line, 'spouseName') || undefined,
      spouseNic: getCell(line, 'spouseNic') || undefined,
      spouseDateOfBirth,
      spouseMobile: getCell(line, 'spouseMobile') || undefined,
      spouseMobile2: getCell(line, 'spouseMobile2') || undefined,
      spouseLandline: getCell(line, 'spouseLandline') || undefined,
      spouseWorkplace: getCell(line, 'spouseWorkplace') || undefined,
      spouseDesignation: getCell(line, 'spouseDesignation') || undefined,
      spouseRelationship: getCell(line, 'spouseRelationship') || undefined,
      spouseAddress: getCell(line, 'spouseAddress') || undefined,
      spouseWorkplaceAddress:
        getCell(line, 'spouseWorkplaceAddress') || undefined,
      children,
      secondaryRoles,
    });
  }

  if (table.length < 2 && errors.length === 0) {
    errors.push({ row: 0, message: 'File has headers but no data rows' });
  }

  // Supervisor Staff IDs must already exist or appear as employeeId in this file.
  const knownStaffIds = new Set<string>([
    ...options.existingEmployeeIds,
    ...seenEmployeeIds,
  ]);
  for (const row of rows) {
    if (!row.supervisorStaffId) continue;
    if (!knownStaffIds.has(row.supervisorStaffId)) {
      errors.push({
        row: row.row,
        field: 'supervisorId',
        message: `Unknown Supervisor ID "${row.supervisorStaffId}". Use an existing Staff ID or one from this file.`,
      });
    }
  }

  return { rows, errors };
}

export function parseAndValidateStaffCsv(
  text: string,
  options: {
    departmentNames: string[];
    designationNames: string[];
    existingEmails: Set<string>;
    existingEmployeeIds: Set<string>;
    reservedEmails?: string[];
  },
) {
  return parseAndValidateStaffTable(parseCsvRows(text), options);
}

export async function parseAndValidateStaffFile(
  buffer: Buffer,
  filename: string,
  options: {
    departmentNames: string[];
    designationNames: string[];
    existingEmails: Set<string>;
    existingEmployeeIds: Set<string>;
    reservedEmails?: string[];
  },
) {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const table = await parseXlsxRows(buffer);
    return parseAndValidateStaffTable(table, options);
  }
  return parseAndValidateStaffCsv(buffer.toString('utf8'), options);
}
