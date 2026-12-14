/**
 * One-time heal: link active non-HOD staff with no supervisorId
 * to their department's active HOD.
 */
import "dotenv/config";
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

const ACTIVE = `('PERMANENT','PROBATION','CONTRACT','INTERN','TRAINEE','ACTIVE','ON_LEAVE')`;

const hods = await pool.query(`
  SELECT DISTINCT ON ("departmentId") id, "departmentId", "fullName"
  FROM users
  WHERE role = 'HOD'
    AND "isSystemAdmin" = false
    AND "departmentId" IS NOT NULL
    AND status IN ${ACTIVE}
  ORDER BY "departmentId", "createdAt" ASC
`);

let linked = 0;
for (const hod of hods.rows) {
  const result = await pool.query(
    `
    UPDATE users
    SET "supervisorId" = $1, "updatedAt" = NOW()
    WHERE "departmentId" = $2
      AND id <> $1
      AND role NOT IN ('HOD', 'COO')
      AND "isSystemAdmin" = false
      AND status IN ${ACTIVE}
      AND "supervisorId" IS NULL
    `,
    [hod.id, hod.departmentId],
  );
  linked += result.rowCount ?? 0;
  console.log(
    `${hod.fullName}: linked ${result.rowCount ?? 0} staff in dept ${hod.departmentId}`,
  );
}

const counts = await pool.query(`
  SELECT
    COUNT(*) FILTER (WHERE role = 'EMPLOYEE' AND "supervisorId" IS NULL) AS emp_null_sup,
    COUNT(*) FILTER (WHERE role = 'EMPLOYEE' AND "supervisorId" IS NOT NULL) AS emp_with_sup
  FROM users
  WHERE "isSystemAdmin" = false
    AND status IN ${ACTIVE}
`);

console.log("done", { linked, ...counts.rows[0] });
await pool.end();
