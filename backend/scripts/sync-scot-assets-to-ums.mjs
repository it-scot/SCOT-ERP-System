#!/usr/bin/env node
/**
 * Idempotently syncs migrated assets, active assignments, custom asset types,
 * and lifecycle history from the `scot-assets` database into the main SCOT UMS
 * database (`scot-database` / `DATABASE_URL`) using fast batched queries.
 *
 * Ownership mapping:
 *  - IT Asset     -> category = IT,     managedBy = DI,    actor = it@scot.lk
 *  - Non-IT Asset -> category = NON_IT, managedBy = ADMIN, actor = admin@scot.lk
 *
 * Employee matching order (against UMS `users`):
 *  1. Exact lowercase email match
 *  2. Normalized employeeId / emp_no match (case-insensitive, strips leading 0s)
 *  3. Exact normalized full name match
 *
 * Safe to re-run:
 *  - Upserts `assets` by `assetCode`
 *  - Reuses existing active `asset_assignments` without creating duplicates
 *  - Deduplicates imported `asset_movements` via `metadata->>'scotAssetsHistoryId'`
 *
 * Usage:
 *   DATABASE_URL="postgresql://..." ASSETS_DB_NAME=scot-assets node backend/scripts/sync-scot-assets-to-ums.mjs
 *   (optional: --dry-run)
 */

import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Client } = require('pg');

const IT_BUILTIN = new Set([
  'laptop',
  'desktop',
  'monitor',
  'mouse',
  'keyboard',
  'printer',
  'ssd',
  'projector',
  'dock',
  'access point',
]);

const NON_IT_BUILTIN = new Set([
  'desk',
  'chair',
  'cabinet',
  'table',
  'whiteboard',
  'air conditioner',
]);

const PREFERRED_SHORT_CODES = {
  headset: 'HDS',
  'laptop bag': 'LBG',
  'laptop charger': 'LCH',
  'mobile phone': 'MOB',
  sim: 'SIM',
  'classroom / location monitor': 'CLM',
  'google chromecast': 'CHR',
};

const DEPT_ALIASES = new Map([
  ['admin dept', ['admin & logistics', 'adm-log', 'admin', 'administration']],
  ['c-suit', ['c-suit', 'csuit', 'c-suite', 'executive']],
  ['civil dept', ['c&c', 'civ', 'civil', 'civil engineering']],
  ["coo's office", ['coo office', 'coo', "coo's office"]],
  ['digital infrastructure', ['digital infrastructure', 'di', 'it']],
  ['eee dept', ['eee', 'electrical', 'electrical & electronic engineering']],
  ['finance dept', ['finance', 'fin', 'accounts']],
  ['hr dept', ['hr', 'human resources']],
  ['library', ['library', 'lib']],
  ['marketing dept', ['marketing', 'mkt']],
  ['me dept', ['mechanical engineering', 'me', 'mechanical']],
  ['r & d dept', ['research & development', 'rnd', 'r&d', 'r & d']],
  ['registrar dept', ['registrar', 'reg']],
  ['school of engineering dept', ['school of engineering', 'soe']],
  ['sobm dept', ['school of business management', 'bus', 'sobm']],
  ['student admission dept', ['student admission', 'adm', 'admissions']],
  ['support staff (security / cleaning)', ['admin & logistics', 'adm-log', 'support staff']],
]);

function percentDecode(value) {
  const escaped = value.replace(/%(?![0-9A-Fa-f]{2})/g, '%25');
  try {
    return decodeURIComponent(escaped);
  } catch {
    return escaped;
  }
}

function parsePgUrl(rawUrl, overrideDbName) {
  const raw = rawUrl.trim().replace(/^['"]|['"]$/g, '');
  const scheme = raw.match(/^(postgres(?:ql)?:\/\/)/i);
  if (!scheme) throw new Error('Invalid PostgreSQL connection URL');
  const rest = raw.slice(scheme[1].length);
  const qIdx = rest.indexOf('?');
  const withoutQ = qIdx === -1 ? rest : rest.slice(0, qIdx);
  const query = qIdx === -1 ? '' : rest.slice(qIdx + 1);
  const slash = withoutQ.indexOf('/');
  const authority = slash === -1 ? withoutQ : withoutQ.slice(0, slash);
  const dbFromUrl = percentDecode(slash === -1 ? '' : withoutQ.slice(slash + 1));
  const at = authority.lastIndexOf('@');
  const userinfo = at === -1 ? '' : authority.slice(0, at);
  const hostport = at === -1 ? authority : authority.slice(at + 1);
  const colon = userinfo.indexOf(':');
  const hpColon = hostport.lastIndexOf(':');
  const host = hpColon === -1 ? hostport : hostport.slice(0, hpColon);
  const port = hpColon === -1 ? 5432 : Number(hostport.slice(hpColon + 1)) || 5432;
  const sslParam = query
    .split('&')
    .map((p) => p.split('='))
    .find(([k]) => k === 'sslmode')?.[1];

  return {
    host,
    port,
    user: percentDecode(colon === -1 ? userinfo : userinfo.slice(0, colon)),
    password: percentDecode(colon === -1 ? '' : userinfo.slice(colon + 1)),
    database: (overrideDbName || dbFromUrl).trim(),
    ...(sslParam && sslParam !== 'disable'
      ? { ssl: { rejectUnauthorized: false } }
      : {}),
  };
}

function normalizeEmpNo(val) {
  const s = String(val ?? '').trim().toUpperCase();
  if (!s) return '';
  if (/^\d+$/.test(s)) return s.replace(/^0+/, '') || '0';
  return s;
}

function normalizeName(val) {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function makeCuidLike(prefix, seed) {
  const hash = crypto.createHash('sha256').update(`${prefix}:${seed}`).digest('hex');
  return `${prefix}_${hash.slice(0, 20)}`;
}

function mapCategory(raw) {
  return String(raw || '').toLowerCase().includes('non-it') ? 'NON_IT' : 'IT';
}

function mapCondition(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'excellent') return 'EXCELLENT';
  if (v === 'good') return 'GOOD';
  if (v === 'fair' || v === 'repair') return 'FAIR';
  if (v === 'damage' || v === 'damaged') return 'DAMAGED';
  return 'GOOD';
}

function mapMovementType(eventType) {
  const v = String(eventType || '').trim().toLowerCase();
  if (v === 'assigned') return 'ASSIGNED';
  if (v === 'returned' || v === 'cleared') return 'RETURNED';
  if (v.includes('repair')) return 'REPAIR_UPDATED';
  return 'UPDATED';
}

function deriveShortCode(typeName) {
  const lower = typeName.trim().toLowerCase();
  if (PREFERRED_SHORT_CODES[lower]) return PREFERRED_SHORT_CODES[lower];
  const words = typeName
    .trim()
    .split(/[\s/_-]+/)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, ''))
    .filter(Boolean);
  if (words.length === 0) return 'CUS';
  if (words.length >= 2) {
    return words
      .map((w) => w[0].toUpperCase())
      .join('')
      .slice(0, 4);
  }
  const single = words[0].toUpperCase();
  return single.length <= 4 ? single : single.slice(0, 3);
}

function matchDepartment(rawName, umsDepts) {
  const key = normalizeName(rawName);
  if (!key) return null;

  const exact = umsDepts.find(
    (d) => normalizeName(d.name) === key || normalizeName(d.code) === key,
  );
  if (exact) return exact;

  const stripped = key.replace(/\bdept\.?$/i, '').trim();
  const candidates = new Set([stripped, ...(DEPT_ALIASES.get(key) ?? [])]);

  for (const cand of candidates) {
    const found = umsDepts.find((d) => {
      const dn = normalizeName(d.name);
      const dc = normalizeName(d.code);
      return dn === cand || dc === cand || dn.includes(cand) || cand.includes(dn);
    });
    if (found) return found;
  }
  return null;
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const mainUrl = process.env.DATABASE_URL?.trim();
  if (!mainUrl) {
    throw new Error('DATABASE_URL is required (pointing to scot-database).');
  }
  const assetsUrl = process.env.ASSETS_DATABASE_URL?.trim();
  const assetsDbName = process.env.ASSETS_DB_NAME?.trim() || 'scot-assets';

  const umsConfig = parsePgUrl(mainUrl);
  const assetsConfig = assetsUrl
    ? parsePgUrl(assetsUrl)
    : parsePgUrl(mainUrl, assetsDbName);

  console.log(`Source scot-assets : ${assetsConfig.host}:${assetsConfig.port}/${assetsConfig.database}`);
  console.log(`Target scot-ums    : ${umsConfig.host}:${umsConfig.port}/${umsConfig.database}`);

  const src = new Client({ ...assetsConfig, connectionTimeoutMillis: 15_000 });
  const dst = new Client({ ...umsConfig, connectionTimeoutMillis: 15_000 });

  await Promise.all([src.connect(), dst.connect()]);

  try {
    const [
      srcEmployeesRes,
      srcAssetsRes,
      srcHistoryRes,
      umsUsersRes,
      umsDeptsRes,
      umsCustomTypesRes,
      umsAssetsRes,
      umsOpenAssignsRes,
      umsImportedMovsRes,
      umsAssetsWithMovRes,
    ] = await Promise.all([
      src.query(`SELECT * FROM employees ORDER BY name ASC`),
      src.query(`SELECT * FROM assets ORDER BY category ASC, code ASC`),
      src.query(`SELECT * FROM asset_history ORDER BY COALESCE(created_at, event_date::timestamptz) ASC`),
      dst.query(`
        SELECT id, email, "employeeId", "fullName", "firstName", "lastName", role, "departmentId", status
        FROM users
      `),
      dst.query(`SELECT id, name, code FROM departments`),
      dst.query(`SELECT id, category, name, "shortCode" FROM asset_custom_types`),
      dst.query(`SELECT id, "assetCode" FROM assets`),
      dst.query(`SELECT id, "assetId", "userId", "departmentId" FROM asset_assignments WHERE "returnedAt" IS NULL`),
      dst.query(`SELECT metadata->>'scotAssetsHistoryId' AS hid FROM asset_movements WHERE metadata ? 'scotAssetsHistoryId'`),
      dst.query(`SELECT DISTINCT "assetId" FROM asset_movements`),
    ]);

    const umsUsers = umsUsersRes.rows;
    const umsDepts = umsDeptsRes.rows;

    const itActor =
      umsUsers.find((u) => normalizeName(u.email) === 'it@scot.lk') ??
      umsUsers.find((u) => u.role === 'DI');
    const adminActor =
      umsUsers.find((u) => normalizeName(u.email) === 'admin@scot.lk') ??
      umsUsers.find((u) => u.role === 'ADMIN_LOGISTICS') ??
      itActor;

    if (!itActor) {
      throw new Error('Could not find it@scot.lk (or any DI user) in UMS users table.');
    }

    const diStockDept = matchDepartment('Digital Infrastructure', umsDepts);
    const adminStockDept = matchDepartment('Admin Dept', umsDepts);

    const userByEmail = new Map();
    const userByEmpNo = new Map();
    const userByName = new Map();
    for (const u of umsUsers) {
      if (u.email) userByEmail.set(normalizeName(u.email), u);
      const empNo = normalizeEmpNo(u.employeeId);
      if (empNo) userByEmpNo.set(empNo, u);
      if (u.fullName) userByName.set(normalizeName(u.fullName), u);
      const cardName = normalizeName(`${u.firstName ?? ''} ${u.lastName ?? ''}`);
      if (cardName && !userByName.has(cardName)) userByName.set(cardName, u);
    }

    const srcEmpById = new Map(srcEmployeesRes.rows.map((e) => [e.id, e]));
    const matchedEmpMap = new Map();
    const unmatchedEmployees = [];
    for (const emp of srcEmployeesRes.rows) {
      const found =
        (emp.email ? userByEmail.get(normalizeName(emp.email)) : null) ||
        (emp.emp_no ? userByEmpNo.get(normalizeEmpNo(emp.emp_no)) : null) ||
        (emp.name ? userByName.get(normalizeName(emp.name)) : null) ||
        null;
      if (found) matchedEmpMap.set(emp.id, found);
      else unmatchedEmployees.push(emp);
    }

    const historyByAssetId = new Map();
    for (const h of srcHistoryRes.rows) {
      if (!h.asset_id) continue;
      const list = historyByAssetId.get(h.asset_id) ?? [];
      list.push(h);
      historyByAssetId.set(h.asset_id, list);
    }

    console.log(
      `Employees matched to UMS: ${matchedEmpMap.size}/${srcEmployeesRes.rows.length} (unmatched: ${unmatchedEmployees.length})`,
    );
    if (unmatchedEmployees.length > 0) {
      console.log(
        'Unmatched scot-assets employees:',
        unmatchedEmployees.map((e) => `${e.emp_no} ${e.name} <${e.email || 'no-email'}> (${e.status})`),
      );
    }

    if (dryRun) {
      console.log(`Dry-run complete. Would sync ${srcAssetsRes.rows.length} assets.`);
      return;
    }

    // Prepare custom types
    const existingCustomKeys = new Set(
      umsCustomTypesRes.rows.map((r) => `${r.category}:${normalizeName(r.name)}`),
    );
    const takenShortCodesByCat = {
      IT: new Set([
        'LAP', 'DTP', 'MON', 'MOU', 'KB', 'PRT', 'SSD', 'PRJ', 'DCK', 'AP',
        ...umsCustomTypesRes.rows.filter((r) => r.category === 'IT').map((r) => r.shortCode.toUpperCase()),
      ]),
      NON_IT: new Set([
        'DSK', 'CHR', 'CAB', 'TBL', 'WB', 'AC',
        ...umsCustomTypesRes.rows.filter((r) => r.category === 'NON_IT').map((r) => r.shortCode.toUpperCase()),
      ]),
    };

    const customTypeRows = [];
    for (const asset of srcAssetsRes.rows) {
      const cat = mapCategory(asset.category);
      const typeName = String(asset.type || 'Other').trim();
      const lower = typeName.toLowerCase();
      if (lower === 'other') continue;
      if (cat === 'IT' && IT_BUILTIN.has(lower)) continue;
      if (cat === 'NON_IT' && NON_IT_BUILTIN.has(lower)) continue;

      const key = `${cat}:${lower}`;
      if (existingCustomKeys.has(key)) continue;

      const taken = takenShortCodesByCat[cat];
      let code = deriveShortCode(typeName);
      let idx = 2;
      while (taken.has(code)) {
        code = `${code.slice(0, 3)}${idx++}`.slice(0, 4);
      }
      taken.add(code);
      existingCustomKeys.add(key);
      customTypeRows.push([makeCuidLike('act', `${cat}:${typeName}`), cat, typeName, code]);
    }

    // Prepare asset, assignment, and movement batches in memory
    const existingAssetIdByCode = new Map(
      umsAssetsRes.rows.map((r) => [r.assetCode.trim().toUpperCase(), r.id]),
    );
    const openAssignByAssetId = new Map();
    for (const a of umsOpenAssignsRes.rows) {
      if (!openAssignByAssetId.has(a.assetId)) {
        openAssignByAssetId.set(a.assetId, a);
      }
    }
    const importedHistoryIds = new Set(
      umsImportedMovsRes.rows.map((r) => r.hid).filter(Boolean),
    );
    const assetsWithAnyMovement = new Set(
      umsAssetsWithMovRes.rows.map((r) => r.assetId),
    );

    const assetRows = [];
    const closeAssignmentIds = [];
    const newAssignmentRows = [];
    const newMovementRows = [];

    const stats = {
      assetsUpserted: 0,
      itAssets: 0,
      nonItAssets: 0,
      employeeAssignments: 0,
      departmentAssignments: 0,
      unmatchedEmployeeAssets: 0,
      movementsInserted: 0,
    };

    for (const row of srcAssetsRes.rows) {
      const category = mapCategory(row.category);
      const managedBy = category === 'IT' ? 'DI' : 'ADMIN';
      const actor = category === 'IT' ? itActor : adminActor;
      const stockDept = category === 'IT' ? diStockDept : adminStockDept;

      if (category === 'IT') stats.itAssets += 1;
      else stats.nonItAssets += 1;

      const historyRows = historyByAssetId.get(row.id) ?? [];
      const earliestHistDate = historyRows
        .map((h) => h.event_date)
        .filter(Boolean)
        .sort()[0];
      const purchaseDate = earliestHistDate || row.updated_at || new Date('2026-08-01');

      const matchedUser = row.employee_id ? matchedEmpMap.get(row.employee_id) ?? null : null;
      const srcEmp = row.employee_id ? srcEmpById.get(row.employee_id) ?? null : null;
      const matchedDept =
        matchDepartment(row.assigned_department, umsDepts) ||
        matchDepartment(row.custodian_department, umsDepts) ||
        matchDepartment(row.location, umsDepts) ||
        (srcEmp ? matchDepartment(srcEmp.department, umsDepts) : null);

      const effLower = String(row.effective_status || row.status || '').trim().toLowerCase();
      const condition = mapCondition(row.condition);

      let assignUserId = null;
      let assignDeptId = null;
      let assignNotes = null;

      if (matchedUser) {
        assignUserId = matchedUser.id;
      } else if (row.employee_id && !matchedUser) {
        stats.unmatchedEmployeeAssets += 1;
        if (matchedDept) {
          assignDeptId = matchedDept.id;
          assignNotes = `Custodian: ${srcEmp?.name || row.custodian_name || 'Unmatched'} (${srcEmp?.emp_no || ''})`.trim();
        }
      } else if (
        effLower === 'assigned' &&
        (row.allocation_type === 'department' || row.allocation_type === 'location')
      ) {
        const targetDept = matchedDept || stockDept;
        if (targetDept) {
          assignDeptId = targetDept.id;
          assignNotes = row.location
            ? `Location: ${row.location}`
            : row.assigned_department
              ? `Department: ${row.assigned_department}`
              : null;
        }
      }

      let status = 'AVAILABLE';
      if (effLower === 'in repair') {
        status = 'UNDER_REPAIR';
      } else if (assignUserId || assignDeptId) {
        status = 'ASSIGNED';
      }

      const currentDepartmentId =
        (assignUserId ? matchedUser.departmentId : null) ||
        assignDeptId ||
        matchedDept?.id ||
        stockDept?.id ||
        null;

      const specs = {
        ...(row.specs && typeof row.specs === 'object' ? row.specs : {}),
        ...(row.location && row.location !== 'Central Stock' ? { location: row.location } : {}),
        ...(row.legacy_code ? { legacyCode: row.legacy_code } : {}),
      };

      const noteParts = [];
      if (row.details && String(row.details).trim()) noteParts.push(String(row.details).trim());
      if (row.location && row.allocation_type === 'location') {
        noteParts.push(`Location: ${row.location}`);
      }
      if (row.employee_id && !matchedUser && srcEmp) {
        noteParts.push(`AssetFlow custodian: ${srcEmp.name} (${srcEmp.emp_no}, ${srcEmp.department})`);
      }
      if (row.legacy_code) {
        noteParts.push(`Original AssetFlow code: ${row.legacy_code}`);
      }
      noteParts.push('Migrated from AssetFlow (scot-assets)');
      const notes = noteParts.join('\n');

      const assetCode = String(row.code).trim();
      const finalAssetId =
        existingAssetIdByCode.get(assetCode.toUpperCase()) ??
        makeCuidLike('ast', row.id);
      const serialNumber =
        row.serial_number && String(row.serial_number).trim()
          ? String(row.serial_number).trim()
          : 'N/A';

      assetRows.push([
        finalAssetId,
        assetCode,
        String(row.name || assetCode).trim(),
        category,
        String(row.type || 'Other').trim(),
        String(row.brand || 'Unknown').trim(),
        String(row.model || 'Unknown').trim(),
        serialNumber,
        Object.keys(specs).length > 0 ? JSON.stringify(specs) : null,
        condition,
        status,
        purchaseDate,
        notes,
        managedBy,
        currentDepartmentId,
      ]);
      stats.assetsUpserted += 1;

      if (assignUserId || assignDeptId) {
        const current = openAssignByAssetId.get(finalAssetId);
        const sameTarget =
          current &&
          current.userId === assignUserId &&
          current.departmentId === assignDeptId;

        if (!sameTarget) {
          if (current) closeAssignmentIds.push(current.id);
          const lastAssignedEvent = [...historyRows]
            .reverse()
            .find((h) => String(h.event_type || '').toLowerCase() === 'assigned');
          const assignedAt =
            lastAssignedEvent?.created_at ||
            lastAssignedEvent?.event_date ||
            row.updated_at ||
            new Date();

          newAssignmentRows.push([
            makeCuidLike('asg', `${finalAssetId}:${assignUserId || assignDeptId}`),
            finalAssetId,
            assignUserId,
            assignDeptId,
            assignedAt,
            actor.id,
            assignNotes || 'Migrated active assignment from AssetFlow (scot-assets)',
          ]);
        }

        if (assignUserId) stats.employeeAssignments += 1;
        else stats.departmentAssignments += 1;
      }

      if (historyRows.length > 0) {
        for (const h of historyRows) {
          if (importedHistoryIds.has(h.id)) continue;
          importedHistoryIds.add(h.id);
          const descParts = [
            `[AssetFlow] ${h.event_type}`,
            h.employee_name ? `— ${h.employee_name}` : null,
            h.department ? `(${h.department})` : null,
            h.note ? `: ${h.note}` : null,
          ].filter(Boolean);

          newMovementRows.push([
            makeCuidLike('mov', h.id),
            finalAssetId,
            mapMovementType(h.event_type),
            descParts.join(' '),
            actor.id,
            JSON.stringify({
              scotAssetsHistoryId: h.id,
              source: 'scot-assets',
              eventType: h.event_type,
              employeeName: h.employee_name,
              department: h.department,
            }),
            h.created_at || h.event_date || new Date(),
          ]);
          stats.movementsInserted += 1;
        }
      } else if (!assetsWithAnyMovement.has(finalAssetId)) {
        assetsWithAnyMovement.add(finalAssetId);
        newMovementRows.push([
          makeCuidLike('mov', `created:${finalAssetId}`),
          finalAssetId,
          'CREATED',
          `Migrated ${assetCode} from AssetFlow (scot-assets)`,
          actor.id,
          JSON.stringify({ source: 'scot-assets', scotAssetsId: row.id }),
          purchaseDate,
        ]);
        stats.movementsInserted += 1;
      }
    }

    await dst.query('BEGIN');

    // 1. Insert custom asset types in one batch
    if (customTypeRows.length > 0) {
      const vals = [];
      const placeholders = customTypeRows.map((r, i) => {
        const b = i * 4;
        vals.push(...r);
        return `($${b + 1}, $${b + 2}::"AssetCategory", $${b + 3}, $${b + 4}, true, NOW(), NOW())`;
      });
      await dst.query(
        `INSERT INTO asset_custom_types (id, category, name, "shortCode", "isActive", "createdAt", "updatedAt")
         VALUES ${placeholders.join(', ')}
         ON CONFLICT (category, name) DO NOTHING`,
        vals,
      );
    }

    // 2. Bulk upsert assets (batches of 100)
    for (const batch of chunk(assetRows, 100)) {
      const vals = [];
      const placeholders = batch.map((r, i) => {
        const b = i * 15;
        vals.push(...r);
        return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}::"AssetCategory", $${b + 5}, $${b + 6}, $${b + 7}, $${b + 8}, $${b + 9}::jsonb, $${b + 10}::"AssetCondition", $${b + 11}::"AssetStatus", $${b + 12}::date, $${b + 13}, $${b + 14}::"AssetManagedBy", $${b + 15}, false, NOW(), NOW())`;
      });
      await dst.query(
        `INSERT INTO assets (
           id, "assetCode", name, category, type, brand, model, "serialNumber",
           specifications, condition, status, "purchaseDate", notes, "managedBy",
           "currentDepartmentId", "hasManufacturerWarranty", "createdAt", "updatedAt"
         )
         VALUES ${placeholders.join(', ')}
         ON CONFLICT ("assetCode") DO UPDATE SET
           name = EXCLUDED.name,
           category = EXCLUDED.category,
           type = EXCLUDED.type,
           brand = EXCLUDED.brand,
           model = EXCLUDED.model,
           "serialNumber" = EXCLUDED."serialNumber",
           specifications = EXCLUDED.specifications,
           condition = EXCLUDED.condition,
           status = EXCLUDED.status,
           notes = EXCLUDED.notes,
           "managedBy" = EXCLUDED."managedBy",
           "currentDepartmentId" = EXCLUDED."currentDepartmentId",
           "updatedAt" = NOW()`,
        vals,
      );
    }

    // 3. Close superseded assignments if any
    if (closeAssignmentIds.length > 0) {
      await dst.query(
        `UPDATE asset_assignments SET "returnedAt" = NOW() WHERE id = ANY($1::text[])`,
        [closeAssignmentIds],
      );
    }

    // 4. Bulk insert new active assignments (batches of 100)
    for (const batch of chunk(newAssignmentRows, 100)) {
      const vals = [];
      const placeholders = batch.map((r, i) => {
        const b = i * 7;
        vals.push(...r);
        return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}::timestamptz, NULL, false, $${b + 6}, $${b + 7}, NOW())`;
      });
      await dst.query(
        `INSERT INTO asset_assignments (
           id, "assetId", "userId", "departmentId", "assignedAt", "returnedAt",
           "isTemporary", "assignedById", notes, "createdAt"
         )
         VALUES ${placeholders.join(', ')}
         ON CONFLICT (id) DO NOTHING`,
        vals,
      );
    }

    // 5. Bulk insert historical movements (batches of 150)
    for (const batch of chunk(newMovementRows, 150)) {
      const vals = [];
      const placeholders = batch.map((r, i) => {
        const b = i * 7;
        vals.push(...r);
        return `($${b + 1}, $${b + 2}, $${b + 3}::"AssetMovementType", $${b + 4}, $${b + 5}, $${b + 6}::jsonb, $${b + 7}::timestamptz)`;
      });
      await dst.query(
        `INSERT INTO asset_movements (id, "assetId", type, description, "actorId", metadata, "createdAt")
         VALUES ${placeholders.join(', ')}
         ON CONFLICT (id) DO NOTHING`,
        vals,
      );
    }

    await dst.query('COMMIT');
    console.log('\n=== SCOT UMS Asset Sync Summary ===');
    console.table({
      ...stats,
      customTypesCreated: customTypeRows.length,
      itActorEmail: itActor.email,
      adminActorEmail: adminActor.email,
    });
  } catch (err) {
    await dst.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    await Promise.all([
      src.end().catch(() => undefined),
      dst.end().catch(() => undefined),
    ]);
  }
}

main().catch((err) => {
  console.error('Sync failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
