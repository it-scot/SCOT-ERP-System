/**
 * Applies `backend/scripts/scot-library-schema.sql` to the `scot-library` database.
 * Uses `LIBRARY_DATABASE_URL`, or derives the sibling DB from `DATABASE_URL` + `LIBRARY_DB_NAME` (default `scot-library`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
    : (process.env.LIBRARY_DB_NAME?.trim() || 'scot-library');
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

const sql = fs.readFileSync(
  path.join(__dirname, 'scot-library-schema.sql'),
  'utf8',
);
const cfg = resolveConfig();
const client = new Client(cfg);
await client.connect();
await client.query(sql);
const res = await client.query(
  `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
);
console.log(
  `Applied scot-library schema to ${cfg.host}:${cfg.port}/${cfg.database}. Tables:`,
  res.rows.map((r) => r.table_name),
);
await client.end();
