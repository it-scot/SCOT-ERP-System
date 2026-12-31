import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';
import { pgPoolConfig, pgPoolConfigForDatabase } from '../config/database-url';

export type RawBiometricPunch = {
  id: string;
  pin: string;
  eventTime: Date;
  readerName: string | null;
  readerState: string | null;
  deviceName: string | null;
  verifyMode: string | null;
  eventName: string | null;
};

type AccTransactionSchema = {
  idCol: string;
  pinCol: string;
  timeCol: string;
  timeIsWithoutTz: boolean;
  readerNameCol: string | null;
  readerStateCol: string | null;
  deviceCol: string | null;
  verifyModeCol: string | null;
  eventNameCol: string | null;
};

const DEFAULT_ATTENDANCE_DB = 'biosecurity-boot';
const RETRY_COOLDOWN_MS = 60_000;
const PUNCH_CACHE_TTL_MS = 20_000;
const PUNCH_CACHE_MAX = 40;

function pickColumn(
  available: Set<string>,
  candidates: string[],
): string | null {
  for (const name of candidates) {
    if (available.has(name)) return name;
  }
  return null;
}

/**
 * Normalize an employee ID / biometric PIN for matching:
 * - trims whitespace
 * - uppercases letters (e.g. t1 -> T1)
 * - strips leading zeros on pure numeric PINs (e.g. 0056 -> 56)
 */
export function normalizePin(value: string | null | undefined): string {
  const trimmed = (value ?? '').trim().toUpperCase();
  if (!trimmed) return '';
  if (/^\d+$/.test(trimmed)) {
    const stripped = trimmed.replace(/^0+/, '');
    return stripped || '0';
  }
  return trimmed;
}

/**
 * Read-only connector for the ZKBioSecurity (`biosecurity-boot`) database's
 * `acc_transaction` table. Uses `ATTENDANCE_DATABASE_URL` when set, or derives
 * a sibling connection from `DATABASE_URL` (same host/user/password/TLS,
 * database `biosecurity-boot`).
 */
@Injectable()
export class BiometricDbService implements OnModuleDestroy {
  private readonly logger = new Logger(BiometricDbService.name);
  private pool: Pool | null = null;
  private schema: AccTransactionSchema | null = null;
  private unavailableUntil = 0;
  private disabledReason: string | null = null;
  private punchCache = new Map<
    string,
    { expires: number; rows: RawBiometricPunch[] }
  >();

  constructor() {
    this.initPool();
  }

  private attachPoolErrorHandler(pool: Pool) {
    pool.on('error', (err) => {
      this.logger.warn(
        `Biometric DB idle pool error (will retry): ${err instanceof Error ? err.message : String(err)}`,
      );
      this.unavailableUntil = Date.now() + 15_000;
    });
  }

  private initPool() {
    const explicitUrl = process.env.ATTENDANCE_DATABASE_URL?.trim();
    const explicitDbName = process.env.ATTENDANCE_DB_NAME?.trim();
    const mainUrl = process.env.DATABASE_URL?.trim();

    const poolMax = Math.max(
      2,
      Math.min(10, Number(process.env.BIOMETRIC_DB_POOL_MAX ?? 4) || 4),
    );

    if (explicitUrl) {
      try {
        this.pool = new Pool({
          ...pgPoolConfig(explicitUrl),
          max: poolMax,
          connectionTimeoutMillis: 4000,
          idleTimeoutMillis: 30_000,
          statement_timeout: 8_000,
          query_timeout: 10_000,
        });
        this.attachPoolErrorHandler(this.pool);
        this.logger.log(
          'Biometric attendance DB configured via ATTENDANCE_DATABASE_URL',
        );
        return;
      } catch (err) {
        this.disabledReason = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Invalid ATTENDANCE_DATABASE_URL: ${this.disabledReason}`,
        );
        return;
      }
    }

    const shouldAutoConnect =
      Boolean(explicitDbName) || process.env.NODE_ENV === 'production';

    if (!shouldAutoConnect || !mainUrl) {
      this.disabledReason =
        'Biometric DB not enabled in local dev (set ATTENDANCE_DATABASE_URL or ATTENDANCE_DB_NAME=biosecurity-boot)';
      return;
    }

    const dbName = explicitDbName || DEFAULT_ATTENDANCE_DB;
    try {
      this.pool = new Pool({
        ...pgPoolConfigForDatabase(mainUrl, dbName),
        max: poolMax,
        connectionTimeoutMillis: 4000,
        idleTimeoutMillis: 30_000,
        statement_timeout: 8_000,
        query_timeout: 10_000,
      });
      this.attachPoolErrorHandler(this.pool);
      this.logger.log(
        `Biometric attendance DB configured on same server (database=${dbName})`,
      );
    } catch (err) {
      this.disabledReason = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Could not configure biometric DB (${dbName}): ${this.disabledReason}`,
      );
    }
  }

  isConfigured(): boolean {
    return this.pool !== null;
  }

  private async resolveSchema(): Promise<AccTransactionSchema | null> {
    if (!this.pool) return null;
    if (this.schema) return this.schema;
    if (Date.now() < this.unavailableUntil) return null;

    try {
      const result = await this.pool.query<{
        column_name: string;
        data_type: string;
      }>(
        `SELECT column_name, data_type
         FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'acc_transaction'`,
      );
      const colTypes = new Map<string, string>(
        result.rows.map((r) => [r.column_name, r.data_type]),
      );
      const cols = new Set(colTypes.keys());
      if (cols.size === 0) {
        this.logger.warn(
          'Table acc_transaction not found in biometric database',
        );
        this.unavailableUntil = Date.now() + RETRY_COOLDOWN_MS;
        return null;
      }

      const pinCol = pickColumn(cols, [
        'pin',
        'emp_code',
        'employee_id',
        'user_pin',
      ]);
      const timeCol = pickColumn(cols, [
        'event_time',
        'punch_time',
        'create_time',
        'log_time',
        'transaction_time',
      ]);

      if (!pinCol || !timeCol) {
        this.logger.warn(
          `acc_transaction is missing required pin/time columns (found: ${[...cols].join(', ')})`,
        );
        this.unavailableUntil = Date.now() + RETRY_COOLDOWN_MS;
        return null;
      }

      const idCol = pickColumn(cols, ['id', 'transaction_id']) ?? timeCol;
      const timeDataType = (colTypes.get(timeCol) ?? '').toLowerCase();
      this.schema = {
        idCol,
        pinCol,
        timeCol,
        timeIsWithoutTz: timeDataType === 'timestamp without time zone',
        readerNameCol: pickColumn(cols, [
          'reader_name',
          'event_point_name',
          'door_name',
          'area_name',
        ]),
        readerStateCol: pickColumn(cols, [
          'reader_state',
          'in_out_state',
          'punch_state',
          'state',
        ]),
        deviceCol: pickColumn(cols, [
          'dev_alias',
          'device_name',
          'dev_sn',
          'terminal_alias',
        ]),
        verifyModeCol: pickColumn(cols, [
          'verify_mode_name',
          'verify_mode_no',
          'verify_type',
        ]),
        eventNameCol: pickColumn(cols, ['event_name', 'event_no']),
      };

      this.logger.log(
        `Resolved acc_transaction schema: pin=${pinCol}, time=${timeCol} (${timeDataType}), reader=${this.schema.readerNameCol ?? 'none'}, state=${this.schema.readerStateCol ?? 'none'}`,
      );
      return this.schema;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Biometric DB unreachable (will retry in ${RETRY_COOLDOWN_MS / 1000}s): ${message}`,
      );
      this.unavailableUntil = Date.now() + RETRY_COOLDOWN_MS;
      return null;
    }
  }

  /**
   * Fetch raw punches from `acc_transaction` between `[start, end)` for the
   * given normalized employee pins (or all pins when `pins` is omitted).
   */
  async fetchPunches(input: {
    start: Date;
    end: Date;
    pins?: string[];
  }): Promise<{ available: boolean; rows: RawBiometricPunch[] }> {
    const schema = await this.resolveSchema();
    if (!schema || !this.pool) {
      return { available: false, rows: [] };
    }

    const cacheKey = this.punchCacheKey(input);
    const cached = this.punchCache.get(cacheKey);
    if (cached && cached.expires > Date.now()) {
      return { available: true, rows: cached.rows };
    }

    const timeExpr = schema.timeIsWithoutTz
      ? `("${schema.timeCol}" AT TIME ZONE 'Asia/Colombo')`
      : `"${schema.timeCol}"`;

    const selectParts = [
      `"${schema.idCol}"::text AS id`,
      `TRIM("${schema.pinCol}"::text) AS pin`,
      `${timeExpr} AS event_time`,
      schema.readerNameCol
        ? `"${schema.readerNameCol}"::text AS reader_name`
        : `NULL::text AS reader_name`,
      schema.readerStateCol
        ? `"${schema.readerStateCol}"::text AS reader_state`
        : `NULL::text AS reader_state`,
      schema.deviceCol
        ? `"${schema.deviceCol}"::text AS device_name`
        : `NULL::text AS device_name`,
      schema.verifyModeCol
        ? `"${schema.verifyModeCol}"::text AS verify_mode`
        : `NULL::text AS verify_mode`,
      schema.eventNameCol
        ? `"${schema.eventNameCol}"::text AS event_name`
        : `NULL::text AS event_name`,
    ];

    // Explicitly empty pin filter must short-circuit rather than fetching all campus pins.
    if (Array.isArray(input.pins) && input.pins.length === 0) {
      return { available: true, rows: [] };
    }

    const params: unknown[] = [input.start, input.end];
    let pinClause = `AND "${schema.pinCol}" IS NOT NULL AND TRIM("${schema.pinCol}"::text) <> ''`;

    if (input.pins && input.pins.length > 0) {
      const normalized = [
        ...new Set(input.pins.map((p) => normalizePin(p)).filter(Boolean)),
      ];
      if (normalized.length === 0) {
        return { available: true, rows: [] };
      }
      params.push(normalized);
      pinClause = `AND (
        UPPER(TRIM("${schema.pinCol}"::text)) = ANY($3::text[])
        OR COALESCE(NULLIF(LTRIM(UPPER(TRIM("${schema.pinCol}"::text)), '0'), ''), '0') = ANY($3::text[])
      )`;
    }

    // Keep the WHERE predicate sargable on the raw column so B-tree indexes on
    // `event_time` are used even when the biometric column is TIMESTAMP WITHOUT TZ.
    const whereTimeClause = schema.timeIsWithoutTz
      ? `"${schema.timeCol}" >= ($1::timestamptz AT TIME ZONE 'Asia/Colombo') AND "${schema.timeCol}" < ($2::timestamptz AT TIME ZONE 'Asia/Colombo')`
      : `"${schema.timeCol}" >= $1 AND "${schema.timeCol}" < $2`;

    const sql = `
      SELECT ${selectParts.join(', ')}
      FROM acc_transaction
      WHERE ${whereTimeClause}
        ${pinClause}
      ORDER BY "${schema.timeCol}" ASC
      LIMIT 10000
    `;

    try {
      const result = await this.pool.query<{
        id: string;
        pin: string;
        event_time: Date | string;
        reader_name: string | null;
        reader_state: string | null;
        device_name: string | null;
        verify_mode: string | null;
        event_name: string | null;
      }>(sql, params);

      const rows: RawBiometricPunch[] = result.rows
        .map((row) => ({
          id: String(row.id),
          pin: normalizePin(row.pin),
          eventTime:
            row.event_time instanceof Date
              ? row.event_time
              : new Date(row.event_time),
          readerName: row.reader_name?.trim() || null,
          readerState: row.reader_state?.trim() || null,
          deviceName: row.device_name?.trim() || null,
          verifyMode: row.verify_mode?.trim() || null,
          eventName: row.event_name?.trim() || null,
        }))
        .filter((row) => row.pin && !Number.isNaN(row.eventTime.getTime()));

      this.rememberPunches(cacheKey, rows);
      return { available: true, rows };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Failed to query acc_transaction: ${message}`);
      this.unavailableUntil = Date.now() + RETRY_COOLDOWN_MS;
      return { available: false, rows: [] };
    }
  }

  async onModuleDestroy() {
    this.punchCache.clear();
    if (this.pool) {
      await this.pool.end().catch(() => undefined);
    }
  }

  private punchCacheKey(input: { start: Date; end: Date; pins?: string[] }) {
    const pins = [
      ...new Set(
        (input.pins ?? []).map((pin) => normalizePin(pin)).filter(Boolean),
      ),
    ]
      .sort()
      .join(',');
    return `${input.start.toISOString()}|${input.end.toISOString()}|${pins || '*'}`;
  }

  private rememberPunches(key: string, rows: RawBiometricPunch[]) {
    if (this.punchCache.size >= PUNCH_CACHE_MAX) {
      const oldest = this.punchCache.keys().next().value;
      if (oldest) this.punchCache.delete(oldest);
    }
    this.punchCache.set(key, {
      expires: Date.now() + PUNCH_CACHE_TTL_MS,
      rows,
    });
  }
}
