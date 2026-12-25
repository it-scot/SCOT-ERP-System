#!/usr/bin/env node
/**
 * Populates the `scot-assets` PostgreSQL database cleanly from an AssetFlow
 * PostgreSQL migration SQL export.
 *
 * Improvements over running the raw export directly:
 *  1. Applies the normalized schema, lookup indexes, and reporting views from
 *     `backend/scripts/scot-assets-schema.sql`.
 *  2. Deterministically resolves duplicate asset codes (e.g. `IT-LAP-2068` ->
 *     `IT-LAP-2068-2`) while preserving the original code in `legacy_code` so
 *     the UNIQUE constraint never aborts the migration.
 *  3. Trims stray whitespace in text fields and skips known test placeholder
 *     rows in `department_requirements` unless `--include-test-requirements`
 *     is passed.
 *  4. Executes inside a single transaction and prints a full verification
 *     summary.
 *
 * Connection env vars (checked in order):
 *  - ASSETS_DATABASE_URL
 *  - DATABASE_URL + ASSETS_DB_NAME (defaults to `scot-assets`)
 *  - PGHOST / PGPORT / PGUSER / PGPASSWORD / PGDATABASE (+ PGSSLMODE=require)
 *
 * Usage:
 *   node backend/scripts/import-scot-assets.mjs --sql /path/to/AssetFlow-PostgreSQL-Migration-2026-12-23.sql
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Client } = require('pg');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseArgs(argv) {
  const out = { sql: '', includeTestRequirements: false, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--sql' && argv[i + 1]) {
      out.sql = argv[++i];
    } else if (arg === '--include-test-requirements') {
      out.includeTestRequirements = true;
    } else if (arg === '--dry-run') {
      out.dryRun = true;
    }
  }
  return out;
}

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
    database: (overrideDbName || dbFromUrl || 'scot-assets').trim(),
    ...(sslParam && sslParam !== 'disable'
      ? { ssl: { rejectUnauthorized: false } }
      : {}),
  };
}

function resolveAssetsPgConfig() {
  const explicit = process.env.ASSETS_DATABASE_URL?.trim();
  if (explicit) return parsePgUrl(explicit);

  const mainUrl = process.env.DATABASE_URL?.trim();
  const dbName = process.env.ASSETS_DB_NAME?.trim() || 'scot-assets';
  if (mainUrl) return parsePgUrl(mainUrl, dbName);

  const host = process.env.PGHOST?.trim();
  if (!host) {
    throw new Error(
      'Set ASSETS_DATABASE_URL, DATABASE_URL (+ optional ASSETS_DB_NAME), or PGHOST/PGUSER/PGPASSWORD.',
    );
  }
  const sslMode = (process.env.PGSSLMODE || 'require').trim().toLowerCase();
  return {
    host,
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER || 'scot_ums_user',
    password: process.env.PGPASSWORD || '',
    database: process.env.PGDATABASE || dbName,
    ...(sslMode !== 'disable' ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

/**
 * Extract complete SQL statements from a script, preserving newlines inside
 * single-quoted string literals (`'...'`, with `''` escapes) and stripping `--`
 * line comments outside quotes.
 */
function splitSqlStatements(sql) {
  const out = [];
  let cur = '';
  let inSingle = false;
  let inLineComment = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }

    if (inSingle) {
      cur += ch;
      if (ch === "'") {
        if (next === "'") {
          cur += next;
          i += 1;
        } else {
          inSingle = false;
        }
      }
      continue;
    }

    if (ch === '-' && next === '-') {
      inLineComment = true;
      i += 1;
      continue;
    }

    if (ch === "'") {
      inSingle = true;
      cur += ch;
      continue;
    }

    if (ch === ';') {
      const stmt = cur.trim();
      if (stmt) out.push(`${stmt};`);
      cur = '';
      continue;
    }

    cur += ch;
  }

  const tail = cur.trim();
  if (tail) out.push(tail);
  return out;
}

/**
 * Parse the first two single-quoted SQL string literals from an
 * `INSERT INTO assets (...) VALUES ('id', 'code', ...)` statement and
 * rewrite duplicate codes deterministically while preserving `legacy_code`.
 */
function rewriteAssetInsert(stmt, seenCodes, renamed) {
  const match = stmt.match(
    /^(INSERT INTO assets \()([^)]+)(\) VALUES \(')([^']+)(' *, *')([^']+)('( *, *[\s\S]*))$/,
  );
  if (!match) return stmt;

  const [, prefix, cols, mid1, id, mid2, rawCode, , afterCode] = match;
  const cleanCode = rawCode.trim();
  let finalCode = cleanCode;
  let legacyCodeSql = 'NULL';

  if (seenCodes.has(cleanCode.toUpperCase())) {
    let suffix = 2;
    while (seenCodes.has(`${cleanCode}-${suffix}`.toUpperCase())) {
      suffix += 1;
    }
    finalCode = `${cleanCode}-${suffix}`;
    legacyCodeSql = `'${cleanCode.replace(/'/g, "''")}'`;
    renamed.push({ id, originalCode: cleanCode, newCode: finalCode });
  }
  seenCodes.add(finalCode.toUpperCase());

  // Inject `legacy_code` column and value right after `code`, and update ON CONFLICT clause.
  const nextCols = cols.replace(/\bcode\b/, 'code, legacy_code');
  const nextAfterCode = afterCode.replace(
    /ON CONFLICT \(id\) DO UPDATE SET code = EXCLUDED\.code/,
    'ON CONFLICT (id) DO UPDATE SET code = EXCLUDED.code, legacy_code = EXCLUDED.legacy_code',
  );
  return `${prefix}${nextCols}${mid1}${id}${mid2}${finalCode}', ${legacyCodeSql}${nextAfterCode}`;
}

function isGarbageTestRequirement(stmt) {
  return (
    stmt.startsWith('INSERT INTO department_requirements') &&
    (stmt.includes("'YJTRGJF'") || stmt.includes("';OIOP;I;jkyliuiouilu'"))
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.sql) {
    throw new Error('Pass --sql <path-to-AssetFlow-PostgreSQL-Migration.sql>');
  }

  const sqlPath = path.resolve(args.sql);
  if (!fs.existsSync(sqlPath)) {
    throw new Error(`SQL file not found: ${sqlPath}`);
  }

  const schemaPath = path.join(__dirname, 'scot-assets-schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  const rawSql = fs.readFileSync(sqlPath, 'utf8');

  const rawStatements = splitSqlStatements(rawSql);
  const seenCodes = new Set();
  const renamed = [];
  const statements = [];
  let skippedTestRows = 0;

  for (const stmt of rawStatements) {
    if (!stmt.startsWith('INSERT INTO ')) continue;

    if (!args.includeTestRequirements && isGarbageTestRequirement(stmt)) {
      skippedTestRows += 1;
      continue;
    }

    if (stmt.startsWith('INSERT INTO assets ')) {
      statements.push(rewriteAssetInsert(stmt, seenCodes, renamed));
    } else {
      statements.push(stmt);
    }
  }

  console.log(`Parsed ${statements.length} INSERT statements from ${path.basename(sqlPath)}.`);
  console.log(`Duplicate asset codes disambiguated: ${renamed.length}`);
  for (const r of renamed) {
    console.log(`  - ${r.originalCode} -> ${r.newCode} (asset id=${r.id})`);
  }
  if (skippedTestRows > 0) {
    console.log(`Skipped test placeholder requirement rows: ${skippedTestRows}`);
  }

  if (args.dryRun) {
    console.log('Dry-run complete. No database writes performed.');
    return;
  }

  const pgConfig = resolveAssetsPgConfig();
  console.log(
    `Connecting to PostgreSQL ${pgConfig.host}:${pgConfig.port}/${pgConfig.database} as ${pgConfig.user}...`,
  );

  const client = new Client({
    ...pgConfig,
    connectionTimeoutMillis: 15_000,
    statement_timeout: 120_000,
  });

  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(schemaSql);

    // Clean out any previously imported test placeholder row if not requested.
    if (!args.includeTestRequirements) {
      await client.query(
        `DELETE FROM department_requirements WHERE item = 'YJTRGJF'`,
      );
    }

    // Batch statements in chunks of 100 for fast WAN execution inside the transaction.
    const BATCH_SIZE = 100;
    for (let i = 0; i < statements.length; i += BATCH_SIZE) {
      const batch = statements.slice(i, i + BATCH_SIZE);
      try {
        await client.query(batch.join('\n'));
      } catch (err) {
        console.error(
          `Failed in batch #${Math.floor(i / BATCH_SIZE) + 1} (statements ${i + 1}-${i + batch.length})`,
        );
        throw err;
      }
    }

    // Normalize whitespace in names/brands/models for clean querying.
    await client.query(`
      UPDATE assets
      SET
        name = REGEXP_REPLACE(TRIM(name), '\\s+', ' ', 'g'),
        brand = NULLIF(TRIM(brand), ''),
        model = NULLIF(TRIM(model), ''),
        serial_number = NULLIF(TRIM(serial_number), ''),
        location = NULLIF(TRIM(location), '')
    `);

    await client.query(`
      UPDATE employees
      SET
        emp_no = TRIM(emp_no),
        name = REGEXP_REPLACE(TRIM(name), '\\s+', ' ', 'g'),
        email = NULLIF(LOWER(TRIM(email)), ''),
        designation = NULLIF(TRIM(designation), '')
    `);

    await client.query('COMMIT');
    console.log('Transaction committed successfully.');

    const summary = await client.query(`
      SELECT
        (SELECT COUNT(*)::int FROM departments) AS departments,
        (SELECT COUNT(*)::int FROM employees) AS employees,
        (SELECT COUNT(*)::int FROM assets) AS assets,
        (SELECT COUNT(*)::int FROM assets WHERE category = 'IT Asset') AS it_assets,
        (SELECT COUNT(*)::int FROM assets WHERE category = 'Non-IT Asset') AS non_it_assets,
        (SELECT COUNT(*)::int FROM asset_history) AS asset_history,
        (SELECT COUNT(*)::int FROM toner_stock) AS toner_stock,
        (SELECT COUNT(*)::int FROM toner_transactions) AS toner_transactions,
        (SELECT COUNT(*)::int FROM department_requirements) AS department_requirements,
        (SELECT COUNT(*)::int FROM vw_employee_assigned_assets) AS assigned_to_employees,
        (SELECT COUNT(*)::int FROM vw_available_items) AS available_stock
    `);
    console.log('\n=== scot-assets Verification Summary ===');
    console.table(summary.rows[0]);

    const byCat = await client.query(`SELECT * FROM vw_asset_summary_by_category`);
    console.log('\n=== Assets by Category & Type ===');
    console.table(byCat.rows);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Import failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
