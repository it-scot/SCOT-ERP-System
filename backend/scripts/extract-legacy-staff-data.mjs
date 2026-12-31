/**
 * Extracts, cleans, validates, and normalizes legacy AppSheet/Excel staff & HR
 * records (`Leave_Management.xlsx`) into a portable gzipped JSON bundle for
 * idempotent import into SCOT Campus UMS (`restore-legacy-staff-data.mjs`).
 *
 * PRIVACY: Output defaults to `backend/scripts/exports/` (gitignored).
 * NEVER commit exported employee PII bundles to git.
 *
 * Usage:
 *   node backend/scripts/extract-legacy-staff-data.mjs <path-to-Leave_Management.xlsx> [output.json.gz]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ExcelJS = require(path.resolve(__dirname, '../node_modules/exceljs'));

const inputPath = process.argv[2];
if (!inputPath) {
  console.error(
    'Usage: node backend/scripts/extract-legacy-staff-data.mjs <path-to-xlsx> [output.json.gz]',
  );
  process.exit(1);
}
const resolvedInput = path.resolve(inputPath);
if (!fs.existsSync(resolvedInput)) {
  console.error(`Input Excel file not found: ${resolvedInput}`);
  process.exit(1);
}

const defaultOutput = path.resolve(
  __dirname,
  'exports/scot-legacy-staff-2026-12-31.json.gz',
);
const outputPath = path.resolve(process.argv[3] || defaultOutput);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function cellText(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') {
    if (v.text !== undefined) return String(v.text).trim();
    if (v.result !== undefined) return cellText(v.result);
    if (Array.isArray(v.richText)) {
      return v.richText.map((r) => r.text ?? '').join('').trim();
    }
    return '';
  }
  return String(v).trim();
}

function collapseSpaces(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

function toIsoDate(v) {
  if (!v) return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const y = v.getUTCFullYear();
    const m = String(v.getUTCMonth() + 1).padStart(2, '0');
    const d = String(v.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = cellText(v);
  if (!s) return null;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const mdy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mdy) {
    return `${mdy[3]}-${mdy[1].padStart(2, '0')}-${mdy[2].padStart(2, '0')}`;
  }
  return null;
}

function toIsoDateTime(v) {
  if (!v) return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return v.toISOString();
  }
  const s = cellText(v);
  if (!s) return null;
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  return null;
}

function toHhMm(v) {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return `${String(v.getUTCHours()).padStart(2, '0')}:${String(v.getUTCMinutes()).padStart(2, '0')}`;
  }
  const s = cellText(v);
  const m = s.match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function normalizePhone(v) {
  const raw = cellText(v);
  if (!raw) return null;
  const digits = raw.replace(/[^\d+]/g, '');
  if (!digits) return null;
  // Excel commonly drops leading zero on 10-digit Sri Lankan phone numbers (e.g. 771234567 -> 0771234567)
  if (/^[1-9]\d{8}$/.test(digits)) {
    return `0${digits}`;
  }
  if (/^94\d{9}$/.test(digits)) {
    return `0${digits.slice(2)}`;
  }
  if (/^\+94\d{9}$/.test(digits)) {
    return `0${digits.slice(3)}`;
  }
  return digits;
}

function round4(n) {
  return Math.round(n * 10_000) / 10_000;
}

function addMonthsUtc(isoDate, months) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const targetMonthIndex = m - 1 + months;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDay);
  return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

function sheetToObjects(ws) {
  const headers = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (c, col) => {
    headers[col] = cellText(c.value);
  });
  const rows = [];
  for (let r = 2; r <= ws.rowCount; r += 1) {
    const row = ws.getRow(r);
    const obj = { _row: r };
    let nonEmpty = false;
    for (let col = 1; col < headers.length; col += 1) {
      const h = headers[col];
      if (!h) continue;
      const raw = row.getCell(col).value;
      obj[h] = raw;
      if (raw !== null && raw !== undefined && cellText(raw) !== '') {
        nonEmpty = true;
      }
    }
    if (nonEmpty) rows.push(obj);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Canonical mappings (matching backend/prisma/seed/* & schema.prisma)
// ---------------------------------------------------------------------------
const DEPT_NAME_MAP = {
  'C-Suite': 'C-Suit',
  HR: 'HR',
  'Student Admissions Office': 'Student Admission',
  'School of Business Management': 'School of Business Management',
  'School of Engineering - Mechanical': 'Mechanical Engineering',
  'School of Engineering - Civil & Construction': 'C&C',
  'School of Engineering - Electrical & Electronic': 'EEE',
  'Admin & Logistics': 'Admin & Logistics',
  'Marketing & Business Development': 'Marketing',
  Finance: 'Finance',
  "COO's Office": 'COO Office',
  "Registrar's Office": 'Registrar',
  'Digital Infrastructure': 'Digital Infrastructure',
  'Research & Development': 'Research & Development',
  'School of Engineering': 'School of Engineering',
  Library: 'Library',
  'Engineering School': 'School of Engineering',
};

const ACADEMIC_DEPARTMENTS = new Set([
  'School of Business Management',
  'Mechanical Engineering',
  'C&C',
  'EEE',
  'School of Engineering',
]);

const DESIGNATION_MAP = {
  'Chief Academic Officer': 'Chief Academic Officer (CAO)',
  'Chief Executive Officer': 'Chief Executive Officer (CEO)',
  'Chief Finance Officer': 'Chief Finance Officer (CFO)',
  'Chief Operations Officer': 'Chief Operations Officer (COO)',
  'Intern - Lab Tech': 'Lab Technician (Intern)',
  'Junior Front Office Executive': 'Front Office Junior Executive',
  'Junior Quality Assurance Executive': 'QA Junior Executive',
  'Lecturer - Grade I & HOD': 'Lecturer - Grade I',
  'Lecturer - Grade I / Deputy HOD': 'Lecturer - Grade I',
  'Senior Lecturer - Grade I & HOD': 'Senior Lecturer - Grade I',
  'Senior Lecturer - Grade II & HOD': 'Senior Lecturer - Grade II',
  'Senior Lecturer - Grade II /Deputy HOD': 'Senior Lecturer - Grade II',
  'Senior Lecturer - Grade II / Deputy HOD': 'Senior Lecturer - Grade II',
  'Manager - Admin & Logistic': 'Manager',
  'Manager - Marketing & Business Development': 'Manager',
  'Senior Manager - HR': 'Senior Manager',
};

const STATUS_MAP = {
  Permanent: 'PERMANENT',
  Probationary: 'PROBATION',
  Intern: 'INTERN',
  Contract: 'CONTRACT',
  Trainee: 'TRAINEE',
  Resigned: 'RESIGNED',
  Dismissed: 'DISMISSED',
  Terminated: 'TERMINATED',
};

const TITLE_MAP = {
  'Mr.': 'MR',
  Mr: 'MR',
  'Mrs.': 'MRS',
  Mrs: 'MRS',
  'Miss.': 'MISS',
  Miss: 'MISS',
  'Ms.': 'MS',
  Ms: 'MS',
  'Dr.': 'DR',
  Dr: 'DR',
  'Prof.': 'PROF',
  Prof: 'PROF',
};

const MARITAL_MAP = {
  Married: 'MARRIED',
  Single: 'SINGLE',
  Divorced: 'DIVORCED',
  Widowed: 'WIDOWED',
};

const DAY_NAME_TO_NUM = {
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
  Sunday: 7,
};

const LEGACY_STAFF_ID_ALIASES = {
  T4: '160', // Wasana Sewwandi (formerly T4)
  T9: '164', // Vinuki Wijekoon (formerly T9)
  '02': '2', // Yohan Deshapriya (zero-padded in 1 leave row)
};

function mapStaffId(raw) {
  const s = collapseSpaces(raw).toUpperCase();
  if (!s) return null;
  return LEGACY_STAFF_ID_ALIASES[s] || s;
}

const EXITED_STATUSES = new Set(['RESIGNED', 'TERMINATED', 'DISMISSED']);

// Explicit HOD staff IDs (active department heads reporting to COO/CAO)
const HOD_STAFF_IDS = new Set([
  '6',   // Student Admission — Senior Manager
  '15',  // EEE (+ ME) — Senior Lecturer Grade I & HOD
  '27',  // C&C — Lecturer Grade I & HOD
  '60',  // Admin & Logistics — Manager
  '62',  // Marketing — Manager
  '63',  // HR — Senior Manager
  '83',  // Research & Development — Manager
  '113', // School of Business Management — Senior Lecturer Grade II & HOD
  '157', // Digital Infrastructure — Manager
]);

function resolveRole(staffId, rawDesig, status) {
  if (EXITED_STATUSES.has(status)) return 'EMPLOYEE';
  if (/Chief Executive Officer/i.test(rawDesig)) return 'CEO';
  if (/Chief Operations Officer/i.test(rawDesig)) return 'COO';
  if (/Chief Finance Officer/i.test(rawDesig)) return 'CFO';
  if (/Chief Academic Officer/i.test(rawDesig)) return 'CAO';
  if (/Deputy HOD/i.test(rawDesig)) return 'DEPUTY_HOD';
  if (/\bHOD\b/i.test(rawDesig) || HOD_STAFF_IDS.has(staffId)) return 'HOD';
  return 'EMPLOYEE';
}

function deriveFirstLastName(preferredRaw, fullName) {
  const preferred = collapseSpaces(preferredRaw);
  const fullParts = fullName.split(' ').filter(Boolean);
  if (preferred) {
    const pParts = preferred.split(' ').filter(Boolean);
    if (pParts.length >= 2) {
      return {
        firstName: pParts[0],
        lastName: pParts.slice(1).join(' '),
      };
    }
    if (pParts.length === 1) {
      const lastFromFull = fullParts.length > 1 ? fullParts[fullParts.length - 1] : null;
      return {
        firstName: pParts[0],
        lastName:
          lastFromFull && lastFromFull.toLowerCase() !== pParts[0].toLowerCase()
            ? lastFromFull
            : null,
      };
    }
  }
  return {
    firstName: fullParts[0] || null,
    lastName: fullParts.length > 1 ? fullParts[fullParts.length - 1] : null,
  };
}

// Leave entitlement logic (mirrors backend/src/hr/leave-entitlement.ts verbatim)
function annualEntitlement(joinedIso, year) {
  const joinYear = Number(joinedIso.slice(0, 4));
  const joinMonth = Number(joinedIso.slice(5, 7)) - 1; // 0-indexed
  const serviceYear = year - joinYear + 1;
  if (serviceYear <= 1) return 0;
  if (serviceYear === 2) {
    if (joinMonth <= 2) return 14;
    if (joinMonth <= 5) return 10;
    if (joinMonth <= 8) return 7;
    return 4;
  }
  return 14;
}

function isOnProbation(status, probationEndIso, asOfIso) {
  if (status === 'PERMANENT') return false;
  if (probationEndIso) return asOfIso < probationEndIso;
  return status === 'PROBATION';
}

function casualEntitlement(joinedIso, year, asOfIso, status, probationEndIso) {
  const joinYear = Number(joinedIso.slice(0, 4));
  const joinMonth = Number(joinedIso.slice(5, 7)) - 1;
  const serviceYear = year - joinYear + 1;
  if (serviceYear < 1) return 0;
  if (isOnProbation(status, probationEndIso, asOfIso)) {
    const capIso = asOfIso < `${year}-12-31` ? asOfIso : `${year}-12-31`;
    const capYear = Number(capIso.slice(0, 4));
    const capMonth = Number(capIso.slice(5, 7)) - 1;
    if (capYear < year) return 0;
    const startMonth = joinYear === year ? joinMonth : 0;
    const endMonth = capYear === year ? capMonth : 11;
    if (endMonth < startMonth) return 0;
    return (endMonth - startMonth + 1) * 0.5;
  }
  return 7;
}

// ---------------------------------------------------------------------------
// Read workbook
// ---------------------------------------------------------------------------
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(resolvedInput);

const deptRows = sheetToObjects(wb.getWorksheet('Departments_Master'));
const deptHashToCanonical = new Map();
for (const d of deptRows) {
  const hash = cellText(d['Department ID']);
  const rawName = collapseSpaces(d['Department Name']);
  if (!hash || !rawName || rawName === 'Department') continue;
  const canonical = DEPT_NAME_MAP[rawName];
  if (!canonical) {
    throw new Error(`Unmapped Department in Departments_Master: "${rawName}" (${hash})`);
  }
  deptHashToCanonical.set(hash, canonical);
}

// Parse Work Schedules first (deduplicating and mapping T4 -> 160, T9 -> 164)
const rawSchedRows = sheetToObjects(wb.getWorksheet('Work Schedules'));
const schedByRawId = new Map();
for (const r of rawSchedRows) {
  const rawSid = collapseSpaces(r['Employee ID']).toUpperCase();
  const dayName = collapseSpaces(r['Day']);
  const dayNum = DAY_NAME_TO_NUM[dayName];
  const startTime = toHhMm(r['Start Time']);
  const endTime = toHhMm(r['End Time']);
  if (!rawSid || !dayNum || !startTime || !endTime) continue;
  if (!schedByRawId.has(rawSid)) schedByRawId.set(rawSid, new Map());
  // First row wins (deduplicates Staff 162's duplicate Friday)
  if (!schedByRawId.get(rawSid).has(dayNum)) {
    schedByRawId.get(rawSid).set(dayNum, { startTime, endTime });
  }
}

// ---------------------------------------------------------------------------
// 1. Employees + Work Schedules
// ---------------------------------------------------------------------------
const empRows = sheetToObjects(wb.getWorksheet('Employees'));
const employees = [];
const employeeById = new Map();
const seenEmails = new Set();
const fixesApplied = [];

for (const e of empRows) {
  const employeeId = collapseSpaces(e['Staff ID']).toUpperCase();
  if (!employeeId) continue;

  const rawStatus = collapseSpaces(e['Status']);
  const status = STATUS_MAP[rawStatus];
  if (!status) throw new Error(`Unknown status "${rawStatus}" on Staff ${employeeId}`);

  const rawTitle = collapseSpaces(e['Title']);
  const title = TITLE_MAP[rawTitle] || null;
  const gender = title === 'MR' ? 'MALE' : title === 'MRS' || title === 'MISS' || title === 'MS' ? 'FEMALE' : null;

  const fullName = collapseSpaces(e['Name in Full']);
  const { firstName, lastName } = deriveFirstLastName(e['Preferred Name'], fullName);

  const rawDesig = collapseSpaces(e['Designation']);
  const designation = DESIGNATION_MAP[rawDesig] || rawDesig;
  const role = resolveRole(employeeId, rawDesig, status);

  const deptHash = cellText(e['Department']);
  const departmentName = deptHashToCanonical.get(deptHash) || null;
  if (!departmentName) {
    throw new Error(`Unknown department hash "${deptHash}" for Staff ${employeeId}`);
  }

  const joinedAt = toIsoDate(e['Date Joined']);
  const probationEndDate =
    status === 'PROBATION' && joinedAt ? addMonthsUtc(joinedAt, 6) : null;

  // Clean Email
  let email = collapseSpaces(e['Email']).toLowerCase();
  if (!email) {
    email = `${(firstName || 'staff').toLowerCase().replace(/[^a-z0-9]/g, '')}.${employeeId.toLowerCase()}.${status.toLowerCase()}@scot.lk`;
    fixesApplied.push(`Staff ${employeeId}: missing email -> ${email}`);
  } else if (seenEmails.has(email)) {
    const oldEmail = email;
    email = `${(firstName || 'staff').toLowerCase().replace(/[^a-z0-9]/g, '')}.${employeeId.toLowerCase()}.${status.toLowerCase()}@scot.lk`;
    fixesApplied.push(`Staff ${employeeId}: duplicate email ${oldEmail} -> ${email}`);
  }
  seenEmails.add(email);

  // Clean DOB
  let dateOfBirth = toIsoDate(e['Date of Birth']);
  if (employeeId === '27' && dateOfBirth === '2026-11-22') {
    dateOfBirth = '1996-11-22';
    fixesApplied.push(`Staff 27: DOB 2026-11-22 -> 1996-11-22 (verified via NIC 963274211V)`);
  } else if (employeeId === '123' && dateOfBirth === '9996-12-16') {
    dateOfBirth = '1996-12-16';
    fixesApplied.push(`Staff 123: DOB 9996-12-16 -> 1996-12-16 (verified via NIC 968511505V)`);
  }

  // Clean NIC
  let nic = collapseSpaces(e['NIC']).replace(/\s+/g, '').toUpperCase() || null;
  if (nic && (nic.includes('/') || nic.includes('-') || (e['NIC'] instanceof Date))) {
    fixesApplied.push(`Staff ${employeeId}: cleared invalid date-in-NIC "${cellText(e['NIC'])}"`);
    nic = null;
  }

  // Clean Personal Email
  let personalEmail = collapseSpaces(e['Personal Email']).toLowerCase() || null;
  if (personalEmail && personalEmail.endsWith('@gmail')) {
    personalEmail = `${personalEmail}.com`;
    fixesApplied.push(`Staff ${employeeId}: personalEmail -> ${personalEmail}`);
  }

  const maritalStatus = MARITAL_MAP[collapseSpaces(e['Marital Status'])] || null;
  const phone = normalizePhone(e['Contact Number']);
  const address = collapseSpaces(e['Address']) || null;
  const emergencyContactName = collapseSpaces(e['Emergency Contact - Name']) || null;
  const emergencyContactRelationship = collapseSpaces(e['Emergency Contact - Relationship']) || null;
  const emergencyContactPhone = normalizePhone(e['Emergency Contact - Mobile']);
  const emergencyContactAddress = collapseSpaces(e['Emergency Contact - Address']) || null;

  let supervisorStaffId = mapStaffId(e['Supervisor']);
  if (supervisorStaffId === employeeId) {
    fixesApplied.push(`Staff ${employeeId}: removed self-supervisor loop`);
    supervisorStaffId = null;
  }

  // Determine schedule & shift
  let dayMap = schedByRawId.get(employeeId);
  if (!dayMap && employeeId === '160') dayMap = schedByRawId.get('T4');
  if (!dayMap && employeeId === '164') dayMap = schedByRawId.get('T9');

  const isAcademicDept = ACADEMIC_DEPARTMENTS.has(departmentName);
  let staffType = isAcademicDept ? 'ACADEMIC' : 'NON_ACADEMIC';
  let shiftName;
  let workSchedules;

  if (dayMap && dayMap.size > 0) {
    const sample = dayMap.values().next().value;
    const hoursKey = `${sample.startTime}-${sample.endTime}`;
    const hoursLabel =
      hoursKey === '08:00-17:00'
        ? '8-5'
        : hoursKey === '09:00-18:00'
          ? '9-6'
          : '8:30-5:30';
    const isTueWedOff = !dayMap.has(2) && !dayMap.has(3) && dayMap.has(6) && dayMap.has(7);
    const isSatSunOff = !dayMap.has(6) && !dayMap.has(7) && dayMap.has(2) && dayMap.has(3);
    if (isTueWedOff) {
      shiftName = `Academic ${hoursLabel}`;
    } else if (isSatSunOff) {
      shiftName = `Standard ${hoursLabel}`;
    } else {
      // Custom schedule (e.g. Staff 165: Tue & Sun off)
      shiftName = isAcademicDept ? `Academic ${hoursLabel}` : `Standard ${hoursLabel}`;
    }
    workSchedules = [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => {
      const slot = dayMap.get(dayOfWeek);
      return {
        dayOfWeek,
        startTime: slot ? slot.startTime : sample.startTime,
        endTime: slot ? slot.endTime : sample.endTime,
        isWorking: Boolean(slot),
      };
    });
  } else {
    // Default schedule for newly-joined / exited staff without rows in Work Schedules
    shiftName = isAcademicDept ? 'Academic 8:30-5:30' : 'Standard 8:30-5:30';
    const offDays = isAcademicDept ? new Set([2, 3]) : new Set([6, 7]);
    workSchedules = [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
      dayOfWeek,
      startTime: '08:30',
      endTime: '17:30',
      isWorking: !offDays.has(dayOfWeek),
    }));
  }

  const empObj = {
    employeeId,
    status,
    title,
    gender,
    fullName,
    firstName,
    lastName,
    designation,
    departmentName,
    role,
    staffType,
    shiftName,
    joinedAt,
    probationEndDate,
    dateOfBirth,
    maritalStatus,
    nic,
    phone,
    email,
    address,
    personalEmail,
    emergencyContactName,
    emergencyContactRelationship,
    emergencyContactPhone,
    emergencyContactAddress,
    supervisorStaffId,
    workSchedules,
  };
  employees.push(empObj);
  employeeById.set(employeeId, empObj);
}

// ---------------------------------------------------------------------------
// 2. Company Declared Holidays (Holidays_Master -> managed_holidays)
// ---------------------------------------------------------------------------
const managedHolidays = [];
for (const h of sheetToObjects(wb.getWorksheet('Holidays_Master'))) {
  const hType = collapseSpaces(h['Holiday Type']);
  if (hType !== 'Company') continue;
  const date = toIsoDate(h['Date']);
  const name = collapseSpaces(h['Holiday Name']);
  if (!date || !name) continue;
  managedHolidays.push({
    id: `legacy_hol_${date}`,
    date,
    name,
    type: 'COMPANY_DECLARED',
    audience: 'ALL_STAFF',
    disableBooking: true,
    note: 'Imported from legacy Holidays_Master (2026)',
  });
}

// ---------------------------------------------------------------------------
// 3. 2026 Leave Requests (Annual, Casual, Lieu, No Pay)
// ---------------------------------------------------------------------------
function mapLeaveStatus(raw) {
  const s = collapseSpaces(raw);
  if (s === 'Approved') return { status: 'APPROVED', balanceDeducted: true };
  if (/^Rejected/i.test(s)) return { status: 'REJECTED', balanceDeducted: false };
  if (/Pending COO/i.test(s)) return { status: 'PENDING_HOD', balanceDeducted: false };
  return { status: 'PENDING_SUPERVISOR', balanceDeducted: false };
}

function resolveHalfDayPeriod(startHhMm) {
  if (!startHhMm) return 'MORNING';
  const hour = Number(startHhMm.split(':')[0]);
  return hour < 12 ? 'MORNING' : 'AFTERNOON';
}

function mapShortDuration(rawLeaveType) {
  const s = collapseSpaces(rawLeaveType);
  if (s === '0.5 Hour') return { shortLeaveDuration: 'MIN_30', hours: 0.5 };
  if (s === '1.0 Hour') return { shortLeaveDuration: 'HOUR_1', hours: 1.0 };
  if (s === '1.5 Hours' || s === '1.5 Hour') return { shortLeaveDuration: 'HOUR_1_5', hours: 1.5 };
  return null;
}

const leaveRequests = [];
const usedByStaff2026 = new Map(); // staffId -> { ANNUAL, CASUAL, NO_PAY, COMP_OFF }
function addUsed2026(staffId, bucket, days) {
  if (!usedByStaff2026.has(staffId)) {
    usedByStaff2026.set(staffId, { ANNUAL: 0, CASUAL: 0, NO_PAY: 0, COMP_OFF: 0 });
  }
  const rec = usedByStaff2026.get(staffId);
  rec[bucket] = round4(rec[bucket] + days);
}

// 3a. Annual Leaves
for (const r of sheetToObjects(wb.getWorksheet('Annual Leaves'))) {
  const rawId = collapseSpaces(r['AL ID']) || `row_${r._row}`;
  const employeeId = mapStaffId(r['Staff ID FK']);
  if (!employeeId || !employeeById.has(employeeId)) continue;
  const startDate = toIsoDate(r['Start Date']);
  const endDate = toIsoDate(r['End Date']) || startDate;
  if (!startDate) continue;
  const days = Math.max(0.5, Number(r['Leave Count'] || 1));
  const durationHours = round4(days * 9);
  const { status, balanceDeducted } = mapLeaveStatus(r['Status']);
  const hodApprovedByStaffId = mapStaffId(r['Manager Response by']) || mapStaffId(r['COO Response by']);
  const hodApprovedAt = toIsoDateTime(r['Manager Responded']) || toIsoDateTime(r['COO Responded']);
  const createdAt = toIsoDateTime(r['Created on']) || `${startDate}T08:00:00.000Z`;
  const reason = collapseSpaces(r['Remarks']) || 'Annual leave (2026 legacy record)';

  leaveRequests.push({
    id: `legacy_al_${rawId}`,
    employeeId,
    type: 'ANNUAL',
    startDate,
    endDate,
    durationHours,
    shortLeaveDuration: null,
    isHalfDay: false,
    halfDayPeriod: null,
    startTime: null,
    endTime: null,
    reason,
    status,
    hodApprovedByStaffId: hodApprovedByStaffId && employeeById.has(hodApprovedByStaffId) ? hodApprovedByStaffId : null,
    hodApprovedAt,
    balanceDeducted,
    createdAt,
  });
  if (status === 'APPROVED') addUsed2026(employeeId, 'ANNUAL', days);
}

// 3b. Casual Leaves
for (const r of sheetToObjects(wb.getWorksheet('Casual Leaves'))) {
  const rawId = collapseSpaces(r['CL ID']) || `row_${r._row}`;
  const employeeId = mapStaffId(r['Staff ID FK']);
  if (!employeeId || !employeeById.has(employeeId)) continue;
  const date = toIsoDate(r['Date']);
  if (!date) continue;
  const lt = collapseSpaces(r['Leave Type']);
  const startTime = toHhMm(r['Start Time']);
  const endTime = toHhMm(r['End Time']);
  const { status, balanceDeducted } = mapLeaveStatus(r['Status']);
  const hodApprovedByStaffId = mapStaffId(r['Manager Response by']);
  const hodApprovedAt = toIsoDateTime(r['Manager Responded']);
  const createdAt = toIsoDateTime(r['Created on']) || `${date}T08:00:00.000Z`;
  const reason = collapseSpaces(r['Reason']) || 'Casual leave (2026 legacy record)';

  let type = 'CASUAL';
  let durationHours = 9;
  let isHalfDay = false;
  let halfDayPeriod = null;
  let shortLeaveDuration = null;

  const shortInfo = mapShortDuration(lt);
  if (shortInfo) {
    type = 'SHORT_LEAVE';
    shortLeaveDuration = shortInfo.shortLeaveDuration;
    durationHours = shortInfo.hours;
  } else if (lt === 'Half Day') {
    type = 'HALF_DAY';
    isHalfDay = true;
    halfDayPeriod = resolveHalfDayPeriod(startTime);
    durationHours = 4.5;
  } else {
    type = 'CASUAL';
    durationHours = 9;
  }

  leaveRequests.push({
    id: `legacy_cl_${rawId}`,
    employeeId,
    type,
    startDate: date,
    endDate: date,
    durationHours,
    shortLeaveDuration,
    isHalfDay,
    halfDayPeriod,
    startTime: type === 'CASUAL' ? null : startTime,
    endTime: type === 'CASUAL' ? null : endTime,
    reason,
    status,
    hodApprovedByStaffId: hodApprovedByStaffId && employeeById.has(hodApprovedByStaffId) ? hodApprovedByStaffId : null,
    hodApprovedAt,
    balanceDeducted,
    createdAt,
  });
  if (status === 'APPROVED') addUsed2026(employeeId, 'CASUAL', round4(durationHours / 9));
}

// 3c. Lieu Leaves -> COMP_OFF
for (const r of sheetToObjects(wb.getWorksheet('Lieu Leaves'))) {
  const rawId = collapseSpaces(r['EXL_ID']) || `row_${r._row}`;
  const employeeId = mapStaffId(r['Staff ID FK']);
  if (!employeeId || !employeeById.has(employeeId)) continue;
  const date = toIsoDate(r['Date']);
  if (!date) continue;
  const lt = collapseSpaces(r['Leave Type']);
  const isHalfDay = lt === 'Half Day';
  const startTime = toHhMm(r['Start Time']);
  const endTime = toHhMm(r['End Time']);
  const durationHours = isHalfDay ? 4.5 : 9;
  const days = isHalfDay ? 0.5 : 1;
  const { status, balanceDeducted } = mapLeaveStatus(r['Status']);
  const hodApprovedByStaffId = mapStaffId(r['Manager Response by']);
  const hodApprovedAt = toIsoDateTime(r['Manager Responded']);
  const createdAt = toIsoDateTime(r['Created on']) || `${date}T08:00:00.000Z`;
  const reason = collapseSpaces(r['Remarks']) || 'Lieu leave (2026 legacy record)';

  leaveRequests.push({
    id: `legacy_ll_${rawId}`,
    employeeId,
    type: 'COMP_OFF',
    startDate: date,
    endDate: date,
    durationHours,
    shortLeaveDuration: null,
    isHalfDay,
    halfDayPeriod: isHalfDay ? resolveHalfDayPeriod(startTime) : null,
    startTime: isHalfDay ? startTime : null,
    endTime: isHalfDay ? endTime : null,
    reason,
    status,
    hodApprovedByStaffId: hodApprovedByStaffId && employeeById.has(hodApprovedByStaffId) ? hodApprovedByStaffId : null,
    hodApprovedAt,
    balanceDeducted,
    createdAt,
  });
  if (status === 'APPROVED') addUsed2026(employeeId, 'COMP_OFF', days);
}

// 3d. No Pay
for (const r of sheetToObjects(wb.getWorksheet('No Pay'))) {
  const rawId = collapseSpaces(r['NP ID']) || `row_${r._row}`;
  const employeeId = mapStaffId(r['Staff ID FK']);
  if (!employeeId || !employeeById.has(employeeId)) continue;
  const date = toIsoDate(r['Date']);
  if (!date) continue;
  const lt = collapseSpaces(r['Leave Type']);
  const startTime = toHhMm(r['Start Time']);
  const endTime = toHhMm(r['End Time']);
  const { status, balanceDeducted } = mapLeaveStatus(r['Status']);
  const hodApprovedByStaffId = mapStaffId(r['Manager Response by']);
  const hodApprovedAt = toIsoDateTime(r['Manager Responded']);
  const createdAt = toIsoDateTime(r['Created on']) || `${date}T08:00:00.000Z`;
  const reason = collapseSpaces(r['Reason']) || 'No-pay leave (2026 legacy record)';

  let durationHours = 9;
  let isHalfDay = false;
  let halfDayPeriod = null;
  let shortLeaveDuration = null;

  const shortInfo = mapShortDuration(lt);
  if (shortInfo) {
    shortLeaveDuration = shortInfo.shortLeaveDuration;
    durationHours = shortInfo.hours;
  } else if (lt === 'Half Day') {
    isHalfDay = true;
    halfDayPeriod = resolveHalfDayPeriod(startTime);
    durationHours = 4.5;
  } else {
    const cnt = Number(r['Leave Count'] || 1);
    durationHours = round4(Math.max(0.5, cnt) * 9);
  }

  leaveRequests.push({
    id: `legacy_np_${rawId}`,
    employeeId,
    type: 'NO_PAY',
    startDate: date,
    endDate: date,
    durationHours,
    shortLeaveDuration,
    isHalfDay,
    halfDayPeriod,
    startTime: isHalfDay || shortLeaveDuration ? startTime : null,
    endTime: isHalfDay || shortLeaveDuration ? endTime : null,
    reason,
    status,
    hodApprovedByStaffId: hodApprovedByStaffId && employeeById.has(hodApprovedByStaffId) ? hodApprovedByStaffId : null,
    hodApprovedAt,
    balanceDeducted,
    createdAt,
  });
  if (status === 'APPROVED') addUsed2026(employeeId, 'NO_PAY', round4(durationHours / 9));
}

// ---------------------------------------------------------------------------
// 4. 2026 Holiday Work (Lieu Leave subset -> off_day_work_requests + CompOff earned)
// ---------------------------------------------------------------------------
const offDayByKey = new Map();
const compOffEarned2026 = new Map();

function statusRank(s) {
  if (s === 'APPROVED') return 3;
  if (s === 'PENDING') return 2;
  return 1;
}

for (const r of sheetToObjects(wb.getWorksheet('Holiday Work'))) {
  if (collapseSpaces(r['Benefit']) !== 'Lieu Leave') continue;
  const employeeId = mapStaffId(r['Staff ID FK']);
  if (!employeeId || !employeeById.has(employeeId)) continue;
  const date = toIsoDate(r['Date']);
  if (!date) continue;

  const rawStatus = collapseSpaces(r['Status']);
  const status =
    rawStatus === 'Approved'
      ? 'APPROVED'
      : rawStatus === 'Rejected'
        ? 'REJECTED'
        : 'PENDING';
  const lt = collapseSpaces(r['Leave Type']);
  const days = Number(r['Leave Count'] || (lt === 'Half Day' ? 0.5 : 1));
  if (status === 'APPROVED') {
    compOffEarned2026.set(employeeId, round4((compOffEarned2026.get(employeeId) || 0) + days));
  }

  const key = `${employeeId}|${date}`;
  const existing = offDayByKey.get(key);
  if (existing && statusRank(existing.status) >= statusRank(status)) {
    continue;
  }

  const decidedByStaffId = mapStaffId(r['Response by']);
  const decidedAt = toIsoDateTime(r['Responded']);
  const createdAt = toIsoDateTime(r['Created on']) || `${date}T08:00:00.000Z`;
  const msg = collapseSpaces(r['Message']);
  const reason = msg
    ? `[${lt || 'Full Day'} - Lieu Leave] ${msg}`
    : `[${lt || 'Full Day'} - Lieu Leave] Holiday/Off-day work (2026 legacy record)`;

  offDayByKey.set(key, {
    id: `legacy_odw_${employeeId}_${date}`,
    employeeId,
    date,
    reason,
    status,
    decidedByStaffId: decidedByStaffId && employeeById.has(decidedByStaffId) ? decidedByStaffId : null,
    decidedAt,
    createdAt,
  });
}
const offDayWorkRequests = [...offDayByKey.values()];

// ---------------------------------------------------------------------------
// 5. 2026 & 2027 Leave Balances + Comp-Off Balances (with 2026 -> 2027 carry-forward)
// ---------------------------------------------------------------------------
const leaveBalances = [];
const compOffBalances = [];
const carryForwardSummary = [];

for (const emp of employees) {
  const joinedIso = emp.joinedAt || '2026-01-01';
  const used2026 = usedByStaff2026.get(emp.employeeId) || {
    ANNUAL: 0,
    CASUAL: 0,
    NO_PAY: 0,
    COMP_OFF: 0,
  };
  const earned2026 = compOffEarned2026.get(emp.employeeId) || 0;
  const isMaternity = emp.gender === 'FEMALE' && emp.maritalStatus === 'MARRIED';
  const isPaternity = emp.gender === 'MALE' && emp.maritalStatus === 'MARRIED';

  // --- 2026 historical balances (all 124 staff) ---
  const ann2026 = annualEntitlement(joinedIso, 2026);
  const cas2026 = casualEntitlement(joinedIso, 2026, '2026-12-31', emp.status, emp.probationEndDate);
  leaveBalances.push(
    { employeeId: emp.employeeId, year: 2026, leaveType: 'ANNUAL', entitled: ann2026, used: used2026.ANNUAL },
    { employeeId: emp.employeeId, year: 2026, leaveType: 'CASUAL', entitled: cas2026, used: used2026.CASUAL },
    { employeeId: emp.employeeId, year: 2026, leaveType: 'BEREAVEMENT', entitled: 5, used: 0 },
    { employeeId: emp.employeeId, year: 2026, leaveType: 'NO_PAY', entitled: 0, used: used2026.NO_PAY },
    { employeeId: emp.employeeId, year: 2026, leaveType: 'COMP_OFF', entitled: earned2026, used: used2026.COMP_OFF },
  );
  if (isMaternity) {
    leaveBalances.push({ employeeId: emp.employeeId, year: 2026, leaveType: 'MATERNITY', entitled: 84, used: 0 });
  }
  if (isPaternity) {
    leaveBalances.push({ employeeId: emp.employeeId, year: 2026, leaveType: 'PATERNITY', entitled: 5, used: 0 });
  }
  compOffBalances.push({
    employeeId: emp.employeeId,
    year: 2026,
    earnedDays: earned2026,
    usedDays: used2026.COMP_OFF,
    notes: earned2026 > 0 || used2026.COMP_OFF > 0 ? 'Imported from 2026 Holiday Work & Lieu Leaves' : null,
  });

  // --- 2027 go-live starting balances (active staff only) ---
  if (!EXITED_STATUSES.has(emp.status)) {
    const ann2027 = annualEntitlement(joinedIso, 2027);
    const cas2027 = casualEntitlement(joinedIso, 2027, '2027-01-01', emp.status, emp.probationEndDate);
    const carry2027 = Math.max(0, round4(earned2026 - used2026.COMP_OFF));
    if (carry2027 > 0) {
      carryForwardSummary.push({
        employeeId: emp.employeeId,
        name: `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.fullName,
        earned2026,
        used2026: used2026.COMP_OFF,
        carry2027,
      });
    }
    leaveBalances.push(
      { employeeId: emp.employeeId, year: 2027, leaveType: 'ANNUAL', entitled: ann2027, used: 0 },
      { employeeId: emp.employeeId, year: 2027, leaveType: 'CASUAL', entitled: cas2027, used: 0 },
      { employeeId: emp.employeeId, year: 2027, leaveType: 'BEREAVEMENT', entitled: 5, used: 0 },
      { employeeId: emp.employeeId, year: 2027, leaveType: 'NO_PAY', entitled: 0, used: 0 },
      { employeeId: emp.employeeId, year: 2027, leaveType: 'COMP_OFF', entitled: carry2027, used: 0 },
    );
    if (isMaternity) {
      leaveBalances.push({ employeeId: emp.employeeId, year: 2027, leaveType: 'MATERNITY', entitled: 84, used: 0 });
    }
    if (isPaternity) {
      leaveBalances.push({ employeeId: emp.employeeId, year: 2027, leaveType: 'PATERNITY', entitled: 5, used: 0 });
    }
    compOffBalances.push({
      employeeId: emp.employeeId,
      year: 2027,
      earnedDays: carry2027,
      usedDays: 0,
      notes: carry2027 > 0 ? `Carried forward ${carry2027} unused day(s) from 2026 Lieu Leave` : null,
    });
  }
}

// ---------------------------------------------------------------------------
// 6. Write gzipped JSON bundle
// ---------------------------------------------------------------------------
const payload = {
  meta: {
    generatedAt: new Date().toISOString(),
    sourceWorkbook: path.basename(resolvedInput),
    schemaVersion: 1,
    counts: {
      employees: employees.length,
      activeEmployees: employees.filter((e) => !EXITED_STATUSES.has(e.status)).length,
      exitedEmployees: employees.filter((e) => EXITED_STATUSES.has(e.status)).length,
      managedHolidays: managedHolidays.length,
      leaveRequests: leaveRequests.length,
      offDayWorkRequests: offDayWorkRequests.length,
      leaveBalances: leaveBalances.length,
      compOffBalances: compOffBalances.length,
      compOffCarryForwardStaff: carryForwardSummary.length,
    },
  },
  shiftsToEnsure: [
    { name: 'Standard 8-5', staffType: 'NON_ACADEMIC', startTime: '08:00', endTime: '17:00', offDays: [6, 7] },
    { name: 'Standard 8:30-5:30', staffType: 'NON_ACADEMIC', startTime: '08:30', endTime: '17:30', offDays: [6, 7] },
    { name: 'Standard 9-6', staffType: 'NON_ACADEMIC', startTime: '09:00', endTime: '18:00', offDays: [6, 7] },
    { name: 'Academic 8-5', staffType: 'ACADEMIC', startTime: '08:00', endTime: '17:00', offDays: [2, 3] },
    { name: 'Academic 8:30-5:30', staffType: 'ACADEMIC', startTime: '08:30', endTime: '17:30', offDays: [2, 3] },
    { name: 'Academic 9-6', staffType: 'ACADEMIC', startTime: '09:00', endTime: '18:00', offDays: [2, 3] },
  ],
  employees,
  managedHolidays,
  leaveRequests,
  offDayWorkRequests,
  leaveBalances,
  compOffBalances,
};

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
const jsonBuf = Buffer.from(JSON.stringify(payload), 'utf8');
const outBuf = outputPath.endsWith('.gz') ? zlib.gzipSync(jsonBuf, { level: 9 }) : jsonBuf;
fs.writeFileSync(outputPath, outBuf);

console.log(`Extracted legacy staff bundle -> ${outputPath} (${(outBuf.length / 1024).toFixed(1)} KB)`);
console.log('Summary:', JSON.stringify(payload.meta.counts, null, 2));
console.log('\nAuto-cleaned anomalies (' + fixesApplied.length + '):');
for (const f of fixesApplied) console.log(' -', f);
console.log('\n2026 -> 2027 Comp-Off carry-forward (' + carryForwardSummary.length + ' active staff):');
for (const c of carryForwardSummary) {
  console.log(` - Staff ${c.employeeId} (${c.name}): earned=${c.earned2026}, used=${c.used2026} -> 2027 carry=${c.carry2027} day(s)`);
}
