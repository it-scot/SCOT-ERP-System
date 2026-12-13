import "dotenv/config";
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

await pool.query(`ALTER TYPE "LeaveStatus" ADD VALUE IF NOT EXISTS 'PENDING_SUPERVISOR'`);
await pool.query(`
  UPDATE "leave_requests"
  SET status = 'PENDING_SUPERVISOR'
  WHERE status = 'PENDING_HOD'
`);
await pool.query(`
  UPDATE "leave_requests"
  SET status = 'PENDING_SUPERVISOR'
  WHERE status = 'PENDING_HR' AND "hodApprovedAt" IS NULL
`);

const counts = await pool.query(`
  SELECT status, COUNT(*)::int AS n
  FROM leave_requests
  GROUP BY status
  ORDER BY status
`);
console.log(counts.rows);
await pool.end();
