/**
 * Idempotent PostgreSQL hardening script for `scot-database` and `scot-assets`.
 *
 * Applies native PostgreSQL primitives that Prisma schema syntax cannot express:
 *   - `scot-database`:
 *       1. O(1) sequence `ticket_no_seq` synced to max existing `tickets.ticketNo`
 *       2. Partial unique index `uq_asset_assignments_active_asset`
 *       3. Partial unique index `uq_scot_warranty_seals_active_asset`
 *       4. Safe CHECK constraints on `bookings`, `work_logs`, `leave_balances`
 *   - `scot-assets`:
 *       1. Expression index `idx_assets_code_upper_trim`
 *       2. Expression index `idx_employees_emp_no_norm`
 *       3. Sort index `idx_toner_tx_sort`
 *
 * Safe to run repeatedly on every deploy.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Pool } = require('pg');

const mainUrl = process.env.DATABASE_URL?.trim();
const assetsUrl = process.env.ASSETS_DATABASE_URL?.trim();

if (!mainUrl) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

function poolOpts(url) {
  const needsSsl =
    /sslmode=(require|verify-ca|verify-full)/i.test(url) ||
    /35\.200\.168\.115/.test(url);
  const cleaned = url.replace(/([?&])sslmode=[^&]+(&?)/i, (_, p1, p2) =>
    p1 === '?' && p2 ? '?' : p2 ? p1 : '',
  );
  return {
    connectionString: cleaned,
    max: 2,
    ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

async function hardenMain() {
  const pool = new Pool(poolOpts(mainUrl));
  try {
    await pool.query(`
      CREATE SEQUENCE IF NOT EXISTS ticket_no_seq START WITH 1001 INCREMENT BY 1;

      SELECT setval(
        'ticket_no_seq',
        GREATEST(
          1000,
          COALESCE(
            (SELECT MAX(NULLIF(regexp_replace("ticketNo", '[^0-9]', '', 'g'), '')::bigint) FROM tickets),
            1000
          )
        ),
        true
      );

      -- Prevent concurrent double-assignment of the same asset at DB layer
      CREATE UNIQUE INDEX IF NOT EXISTS uq_asset_assignments_active_asset
        ON asset_assignments ("assetId")
        WHERE "returnedAt" IS NULL;

      -- Only one active SCOT warranty seal per asset at a time
      CREATE UNIQUE INDEX IF NOT EXISTS uq_scot_warranty_seals_active_asset
        ON scot_warranty_seals ("assetId")
        WHERE "isActive" = TRUE;

      -- Prevent concurrent double-hold of the same asset for two onboarding candidates
      CREATE UNIQUE INDEX IF NOT EXISTS uq_onboarding_asset_holds_active_asset
        ON onboarding_asset_holds ("assetId")
        WHERE "releasedAt" IS NULL AND "convertedAt" IS NULL;

      -- Prevent duplicate active resignations for the same employee
      CREATE UNIQUE INDEX IF NOT EXISTS uq_resignation_requests_active_user
        ON resignation_requests ("userId")
        WHERE status IN ('WITHDRAWAL_OPEN', 'CONFIRMED', 'COMPLETED');

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_bookings_end_after_start'
        ) THEN
          ALTER TABLE bookings
            ADD CONSTRAINT chk_bookings_end_after_start
            CHECK ("endDateTime" > "startDateTime") NOT VALID;
          ALTER TABLE bookings VALIDATE CONSTRAINT chk_bookings_end_after_start;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_bookings_quantity_positive'
        ) THEN
          ALTER TABLE bookings
            ADD CONSTRAINT chk_bookings_quantity_positive
            CHECK (quantity >= 1) NOT VALID;
          ALTER TABLE bookings VALIDATE CONSTRAINT chk_bookings_quantity_positive;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_work_logs_minutes_positive'
        ) THEN
          ALTER TABLE work_logs
            ADD CONSTRAINT chk_work_logs_minutes_positive
            CHECK ("minutesSpent" > 0) NOT VALID;
          ALTER TABLE work_logs VALIDATE CONSTRAINT chk_work_logs_minutes_positive;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_leave_balances_used_nonneg'
        ) THEN
          ALTER TABLE leave_balances
            ADD CONSTRAINT chk_leave_balances_used_nonneg
            CHECK (used >= 0) NOT VALID;
          ALTER TABLE leave_balances VALIDATE CONSTRAINT chk_leave_balances_used_nonneg;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_leave_balances_entitled_nonneg'
        ) THEN
          ALTER TABLE leave_balances
            ADD CONSTRAINT chk_leave_balances_entitled_nonneg
            CHECK (entitled >= 0) NOT VALID;
          ALTER TABLE leave_balances VALIDATE CONSTRAINT chk_leave_balances_entitled_nonneg;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_comp_off_balances_nonneg'
        ) THEN
          ALTER TABLE comp_off_balances
            ADD CONSTRAINT chk_comp_off_balances_nonneg
            CHECK ("earnedDays" >= 0 AND "usedDays" >= 0) NOT VALID;
          ALTER TABLE comp_off_balances VALIDATE CONSTRAINT chk_comp_off_balances_nonneg;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_classrooms_seats_positive'
        ) THEN
          ALTER TABLE classrooms
            ADD CONSTRAINT chk_classrooms_seats_positive
            CHECK (seats > 0 AND "maxSeats" >= seats) NOT VALID;
          ALTER TABLE classrooms VALIDATE CONSTRAINT chk_classrooms_seats_positive;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_ticket_feedback_rating_range'
        ) THEN
          ALTER TABLE ticket_feedback
            ADD CONSTRAINT chk_ticket_feedback_rating_range
            CHECK (rating >= 1 AND rating <= 5) NOT VALID;
          ALTER TABLE ticket_feedback VALIDATE CONSTRAINT chk_ticket_feedback_rating_range;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_salary_slips_month_year'
        ) THEN
          ALTER TABLE salary_slips
            ADD CONSTRAINT chk_salary_slips_month_year
            CHECK (month >= 1 AND month <= 12 AND year >= 2000) NOT VALID;
          ALTER TABLE salary_slips VALIDATE CONSTRAINT chk_salary_slips_month_year;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_work_schedules_dow'
        ) THEN
          ALTER TABLE work_schedules
            ADD CONSTRAINT chk_work_schedules_dow
            CHECK ("dayOfWeek" >= 1 AND "dayOfWeek" <= 7) NOT VALID;
          ALTER TABLE work_schedules VALIDATE CONSTRAINT chk_work_schedules_dow;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_procurement_quantity_positive'
        ) THEN
          ALTER TABLE procurement_requests
            ADD CONSTRAINT chk_procurement_quantity_positive
            CHECK (quantity >= 1) NOT VALID;
          ALTER TABLE procurement_requests VALIDATE CONSTRAINT chk_procurement_quantity_positive;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_quotations_amount_nonneg'
        ) THEN
          ALTER TABLE quotations
            ADD CONSTRAINT chk_quotations_amount_nonneg
            CHECK (amount >= 0) NOT VALID;
          ALTER TABLE quotations VALIDATE CONSTRAINT chk_quotations_amount_nonneg;
        END IF;
      END $$;
    `);
    const seq = await pool.query(`SELECT last_value FROM ticket_no_seq`);
    console.log(
      `Hardened scot-database cleanly (ticket_no_seq=${seq.rows[0]?.last_value}).`,
    );
  } finally {
    await pool.end();
  }
}

async function hardenAssets() {
  if (!assetsUrl) {
    console.log('ASSETS_DATABASE_URL not set; skipping scot-assets hardening.');
    return;
  }
  const pool = new Pool(poolOpts(assetsUrl));
  try {
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_assets_code_upper_trim
        ON assets (UPPER(TRIM(code)));

      DROP INDEX IF EXISTS idx_employees_emp_no_norm;
      CREATE INDEX idx_employees_emp_no_norm
        ON employees (COALESCE(NULLIF(LTRIM(UPPER(TRIM(emp_no)), '0'), ''), '0'));

      CREATE INDEX IF NOT EXISTS idx_toner_tx_sort
        ON toner_transactions (created_at DESC, tx_date DESC);
    `);
    console.log('Hardened scot-assets expression indexes cleanly.');
  } finally {
    await pool.end();
  }
}

await hardenMain();
await hardenAssets();
