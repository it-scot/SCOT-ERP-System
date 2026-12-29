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
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import pg from 'pg';

const { Client } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveConfig() {
  const explicit = process.env.LIBRARY_DATABASE_URL?.trim();
  const baseUrl = explicit || process.env.DATABASE_URL?.trim();
  if (!baseUrl) {
    throw new Error('Set LIBRARY_DATABASE_URL or DATABASE_URL');
  }
  const u = new URL(baseUrl);
  const dbName = explicit
    ? u.pathname.replace(/^\//, '')
    : process.env.LIBRARY_DB_NAME?.trim() || 'scot-library';
  const sslmode = u.searchParams.get('sslmode');
  return {
    host: u.hostname,
    port: Number(u.port || 5432),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: dbName,
    ssl:
      sslmode && sslmode !== 'disable'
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

  // 2. Stream records from .ndjson.gz (or plain .ndjson)
  const rawStream = fs.createReadStream(exportPath);
  const stream = exportPath.endsWith('.gz')
    ? rawStream.pipe(zlib.createGunzip())
    : rawStream;
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  let count = 0;
  let coversCount = 0;
  await client.query('BEGIN');
  try {
    for await (const line of rl) {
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
