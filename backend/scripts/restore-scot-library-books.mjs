/**
 * Applies `scot-library-schema.sql` and idempotently imports a gzipped NDJSON
 * book catalog export (including Dewey classification & BYTEA cover images)
 * into `scot-library` (local or Cloud SQL production).
 *
 * Usage:
 *   DATABASE_URL="postgresql://...sslmode=require" \
 *     node scripts/restore-scot-library-books.mjs scripts/exports/scot-library-books-2026-12-29.ndjson.gz
 *
 * Or with explicit LIBRARY_DATABASE_URL / LIBRARY_DB_NAME.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import pg from 'pg';

const { Client } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

function percentDecode(value) {
  const escaped = String(value).replace(/%(?![0-9A-Fa-f]{2})/g, '%25');
  try {
    return decodeURIComponent(escaped);
  } catch {
    return escaped.replace(/%([0-9A-Fa-f]{2})/g, (m) => {
      try {
        return decodeURIComponent(m);
      } catch {
        return m;
      }
    });
  }
}

function resolveConfig() {
  const explicit = process.env.LIBRARY_DATABASE_URL?.trim();
  const baseUrl = (explicit || process.env.DATABASE_URL?.trim() || '')
    .replace(/^['"]|['"]$/g, '');
  if (!baseUrl) {
    throw new Error('Set LIBRARY_DATABASE_URL or DATABASE_URL');
  }
  const scheme = baseUrl.match(/^(postgres(?:ql)?:\/\/)/i);
  if (!scheme) throw new Error('Invalid PostgreSQL URL');
  const rest = baseUrl.slice(scheme[1].length);
  const qIdx = rest.indexOf('?');
  const withoutQuery = qIdx === -1 ? rest : rest.slice(0, qIdx);
  const query = qIdx === -1 ? '' : rest.slice(qIdx + 1);
  const slash = withoutQuery.indexOf('/');
  const authority = slash === -1 ? withoutQuery : withoutQuery.slice(0, slash);
  const urlDb = percentDecode(slash === -1 ? '' : withoutQuery.slice(slash + 1));
  const at = authority.lastIndexOf('@');
  const userinfo = at === -1 ? '' : authority.slice(0, at);
  const hostport = at === -1 ? authority : authority.slice(at + 1);
  const colon = userinfo.indexOf(':');
  const portColon = hostport.lastIndexOf(':');
  const host = portColon === -1 ? hostport : hostport.slice(0, portColon);
  const port = portColon === -1 ? 5432 : Number(hostport.slice(portColon + 1)) || 5432;
  const user = percentDecode(colon === -1 ? userinfo : userinfo.slice(0, colon));
  const password = percentDecode(colon === -1 ? '' : userinfo.slice(colon + 1));
  const dbName = explicit
    ? urlDb
    : process.env.LIBRARY_DB_NAME?.trim() || 'scot-library';
  const sslParam =
    query
      .split('&')
      .map((p) => p.split('='))
      .find(([k]) => k === 'sslmode')?.[1] || '';
  return {
    host,
    port,
    user,
    password,
    database: dbName,
    ssl:
      sslParam && sslParam !== 'disable'
        ? { rejectUnauthorized: false }
        : undefined,
  };
}

const inputArg = process.argv[2];
if (!inputArg) {
  console.error(
    'Usage: node scripts/restore-scot-library-books.mjs <path-to-export.ndjson.gz>',
  );
  process.exit(1);
}
const exportPath = path.resolve(inputArg);
if (!fs.existsSync(exportPath)) {
  console.error(`Export file not found: ${exportPath}`);
  process.exit(1);
}

const schemaSql = fs.readFileSync(
  path.join(__dirname, 'scot-library-schema.sql'),
  'utf8',
);

const cfg = resolveConfig();
const client = new Client(cfg);
await client.connect();

try {
  // 1. Ensure schema, columns, and indexes are up to date
  await client.query(schemaSql);
  console.log(
    `Verified scot-library schema on ${cfg.host}:${cfg.port}/${cfg.database}`,
  );

  // 2. Read all records reliably from .ndjson.gz (or plain .ndjson)
  const rawBuf = fs.readFileSync(exportPath);
  const text = (exportPath.endsWith('.gz') ? zlib.gunzipSync(rawBuf) : rawBuf).toString('utf8');
  const lines = text.split(/\r?\n/);

  let count = 0;
  let coversCount = 0;
  await client.query('BEGIN');
  try {
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const b = JSON.parse(trimmed);
      const coverBytes = b.cover_data_b64
        ? Buffer.from(b.cover_data_b64, 'base64')
        : null;

      await client.query(
        `INSERT INTO library_books (
           book_code, title, author, isbn, category, book_class, sub_class,
           publisher, publication_year, edition, language, shelf_location,
           description, cover_etag, cover_mime, cover_data,
           total_qty, available_qty, is_active
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           $8, $9, $10, $11, $12,
           $13, $14, $15, $16,
           $17, $18, $19
         )
         ON CONFLICT (book_code) DO UPDATE SET
           title = EXCLUDED.title,
           author = EXCLUDED.author,
           isbn = COALESCE(EXCLUDED.isbn, library_books.isbn),
           category = EXCLUDED.category,
           book_class = EXCLUDED.book_class,
           sub_class = EXCLUDED.sub_class,
           publisher = COALESCE(EXCLUDED.publisher, library_books.publisher),
           publication_year = COALESCE(EXCLUDED.publication_year, library_books.publication_year),
           edition = COALESCE(EXCLUDED.edition, library_books.edition),
           language = EXCLUDED.language,
           shelf_location = COALESCE(library_books.shelf_location, EXCLUDED.shelf_location),
           description = COALESCE(EXCLUDED.description, library_books.description),
           cover_etag = COALESCE(library_books.cover_etag, EXCLUDED.cover_etag),
           cover_mime = COALESCE(library_books.cover_mime, EXCLUDED.cover_mime),
           cover_data = COALESCE(library_books.cover_data, EXCLUDED.cover_data),
           is_active = EXCLUDED.is_active`,
        [
          b.book_code,
          b.title,
          b.author,
          b.isbn ?? null,
          b.category,
          b.book_class ?? null,
          b.sub_class ?? null,
          b.publisher ?? null,
          b.publication_year ?? null,
          b.edition ?? null,
          b.language || 'English',
          b.shelf_location ?? null,
          b.description ?? null,
          b.cover_etag ?? null,
          b.cover_mime ?? null,
          coverBytes,
          Number(b.total_qty ?? 1),
          Number(b.available_qty ?? 1),
          b.is_active !== false,
        ],
      );
      count += 1;
      if (coverBytes) coversCount += 1;
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }

  const verify = await client.query(
    `SELECT COUNT(*)::int AS total,
            COUNT(book_class)::int AS with_class,
            COUNT(sub_class)::int AS with_subclass,
            COUNT(cover_data)::int AS with_cover,
            COUNT(isbn)::int AS with_isbn
     FROM library_books
     WHERE is_active = TRUE`,
  );
  console.log(
    `Upserted ${count} books (${coversCount} with cover images) into ${cfg.host}:${cfg.port}/${cfg.database}`,
  );
  console.log('Target DB summary:', verify.rows[0]);
} finally {
  await client.end();
}
