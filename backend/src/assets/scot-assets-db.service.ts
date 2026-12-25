import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';
import { pgPoolConfig, pgPoolConfigForDatabase } from '../config/database-url';

export type ScotAssetsEmployeeAssetRow = {
  id: string;
  assetCode: string;
  legacyCode: string | null;
  name: string;
  category: 'IT' | 'NON_IT';
  type: string;
  brand: string;
  model: string;
  serialNumber: string;
  location: string | null;
  status: 'AVAILABLE' | 'ASSIGNED' | 'UNDER_REPAIR' | 'RETIRED';
  condition: 'EXCELLENT' | 'GOOD' | 'FAIR' | 'DAMAGED';
  verified: boolean;
  specifications: Record<string, unknown> | null;
  details: string | null;
  updatedAt: string | null;
  departmentName: string | null;
};

export type ScotAssetsHistoryRow = {
  id: string;
  eventDate: string | null;
  createdAt: string | null;
  eventType: string;
  employeeName: string | null;
  department: string | null;
  note: string | null;
};

export type ScotTonerStockRow = {
  id: string;
  printerBrand: string | null;
  printerModel: string;
  tonerModel: string;
  color: string;
  quantity: number;
  minStock: number;
  storageLocation: string | null;
  notes: string | null;
  updatedAt: string | null;
};

export type ScotTonerTransactionRow = {
  id: string;
  tonerId: string | null;
  printerCode: string | null;
  printerName: string | null;
  printerModel: string;
  tonerModel: string;
  color: string | null;
  txType: string;
  quantity: number;
  resultingStock: number;
  department: string | null;
  recipientName: string | null;
  performedBy: string | null;
  txDate: string | null;
  createdAt: string | null;
  note: string | null;
};

const DEFAULT_ASSETS_DB = 'scot-assets';
const CONNECT_COOLDOWN_MS = 60_000;
const QUERY_COOLDOWN_MS = 15_000;
const CACHE_TTL_MS = 300_000;
const TONER_CACHE_TTL_MS = 90_000;
const CACHE_MAX = 150;

function normalizeEmpNo(value: string | null | undefined): string {
  const trimmed = (value ?? '').trim().toUpperCase();
  if (!trimmed) return '';
  if (/^\d+$/.test(trimmed)) {
    return trimmed.replace(/^0+/, '') || '0';
  }
  return trimmed;
}

function mapCategory(raw: string | null | undefined): 'IT' | 'NON_IT' {
  return (raw ?? '').toLowerCase().includes('non-it') ? 'NON_IT' : 'IT';
}

function mapCondition(
  raw: string | null | undefined,
): 'EXCELLENT' | 'GOOD' | 'FAIR' | 'DAMAGED' {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === 'excellent') return 'EXCELLENT';
  if (v === 'good') return 'GOOD';
  if (v === 'fair' || v === 'repair') return 'FAIR';
  if (v === 'damage' || v === 'damaged') return 'DAMAGED';
  return 'GOOD';
}

function mapStatus(
  effectiveStatus: string | null | undefined,
  status: string | null | undefined,
): 'AVAILABLE' | 'ASSIGNED' | 'UNDER_REPAIR' | 'RETIRED' {
  const v = (effectiveStatus || status || '').trim().toLowerCase();
  if (v === 'in repair') return 'UNDER_REPAIR';
  if (v === 'assigned') return 'ASSIGNED';
  return 'AVAILABLE';
}

function toIsoDate(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const str = String(value).trim();
  return str || null;
}

/**
 * Read-only connector to the sibling `scot-assets` PostgreSQL database on the
 * same Cloud SQL server (same host/user/password/TLS as `DATABASE_URL`), or an
 * explicit `ASSETS_DATABASE_URL`. Mirrors `BiometricDbService`.
 */
@Injectable()
export class ScotAssetsDbService implements OnModuleDestroy {
  private readonly logger = new Logger(ScotAssetsDbService.name);
  private pool: Pool | null = null;
  private unavailableUntil = 0;
  private employeeCache = new Map<
    string,
    { expires: number; rows: ScotAssetsEmployeeAssetRow[] }
  >();
  private historyCache = new Map<
    string,
    { expires: number; rows: ScotAssetsHistoryRow[] }
  >();
  private tonerCache: {
    expires: number;
    data: {
      available: boolean;
      stock: ScotTonerStockRow[];
      transactions: ScotTonerTransactionRow[];
    };
  } | null = null;

  constructor() {
    this.initPool();
  }

  private attachPoolErrorHandler(pool: Pool) {
    pool.on('error', (err) => {
      this.logger.warn(
        `SCOT Assets DB idle pool error (will retry): ${err instanceof Error ? err.message : String(err)}`,
      );
      this.unavailableUntil = Date.now() + QUERY_COOLDOWN_MS;
    });
  }

  private recordFailure(err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const isConnError =
      /ECONNREFUSED|ETIMEDOUT|ENOTFOUND|password authentication|no pg_hba/i.test(
        msg,
      );
    this.unavailableUntil =
      Date.now() + (isConnError ? CONNECT_COOLDOWN_MS : QUERY_COOLDOWN_MS);
  }

  private initPool() {
    const explicitUrl = process.env.ASSETS_DATABASE_URL?.trim();
    const explicitDbName = process.env.ASSETS_DB_NAME?.trim();
    const mainUrl = process.env.DATABASE_URL?.trim();

    const poolMax = Math.max(
      2,
      Math.min(10, Number(process.env.ASSETS_DB_POOL_MAX ?? 4) || 4),
    );

    if (explicitUrl) {
      try {
        this.pool = new Pool({
          ...pgPoolConfig(explicitUrl),
          max: poolMax,
          connectionTimeoutMillis: 4000,
          idleTimeoutMillis: 30_000,
          statement_timeout: 6_000,
          query_timeout: 8_000,
        });
        this.attachPoolErrorHandler(this.pool);
        this.logger.log('SCOT Assets DB configured via ASSETS_DATABASE_URL');
        return;
      } catch (err) {
        this.logger.warn(
          `Invalid ASSETS_DATABASE_URL: ${err instanceof Error ? err.message : String(err)}`,
        );
        return;
      }
    }

    const shouldAutoConnect =
      Boolean(explicitDbName) || process.env.NODE_ENV === 'production';

    if (!shouldAutoConnect || !mainUrl) {
      return;
    }

    const dbName = explicitDbName || DEFAULT_ASSETS_DB;
    try {
      this.pool = new Pool({
        ...pgPoolConfigForDatabase(mainUrl, dbName),
        max: poolMax,
        connectionTimeoutMillis: 4000,
        idleTimeoutMillis: 30_000,
        statement_timeout: 6_000,
        query_timeout: 8_000,
      });
      this.attachPoolErrorHandler(this.pool);
      this.logger.log(
        `SCOT Assets DB configured on same server (database=${dbName})`,
      );
    } catch (err) {
      this.logger.warn(
        `Could not configure SCOT Assets DB (${dbName}): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  isConfigured(): boolean {
    return this.pool !== null;
  }

  async findAssignedAssetsForEmployee(input: {
    email?: string | null;
    employeeId?: string | null;
  }): Promise<{ available: boolean; rows: ScotAssetsEmployeeAssetRow[] }> {
    if (!this.pool || Date.now() < this.unavailableUntil) {
      return { available: false, rows: [] };
    }

    const email = (input.email ?? '').trim().toLowerCase();
    const empNo = normalizeEmpNo(input.employeeId);
    if (!email && !empNo) {
      return { available: true, rows: [] };
    }

    const cacheKey = `${email}|${empNo}`;
    const cached = this.employeeCache.get(cacheKey);
    if (cached && cached.expires > Date.now()) {
      return { available: true, rows: cached.rows };
    }

    try {
      const result = await this.pool.query<{
        id: string;
        code: string;
        legacy_code: string | null;
        name: string;
        category: string;
        type: string;
        brand: string | null;
        model: string | null;
        serial_number: string | null;
        location: string | null;
        status: string;
        effective_status: string;
        condition: string;
        verified: boolean;
        specs: Record<string, unknown> | null;
        details: string | null;
        updated_at: Date | string | null;
        department: string | null;
      }>(
        `SELECT
           a.id,
           a.code,
           a.legacy_code,
           a.name,
           a.category,
           a.type,
           a.brand,
           a.model,
           a.serial_number,
           a.location,
           a.status,
           a.effective_status,
           a.condition,
           a.verified,
           a.specs,
           a.details,
           a.updated_at,
           e.department
         FROM employees e
         JOIN assets a ON a.employee_id = e.id
         WHERE ($1 <> '' AND LOWER(TRIM(e.email)) = $1)
            OR ($2 <> '' AND (
                 UPPER(TRIM(e.emp_no)) = $2
                 OR COALESCE(NULLIF(LTRIM(UPPER(TRIM(e.emp_no)), '0'), ''), '0') = $2
               ))
         ORDER BY a.category ASC, a.type ASC, a.code ASC
         LIMIT 200`,
        [email, empNo],
      );

      const rows: ScotAssetsEmployeeAssetRow[] = result.rows.map((r) => ({
        id: r.id,
        assetCode: r.code.trim(),
        legacyCode: r.legacy_code?.trim() || null,
        name: r.name.trim(),
        category: mapCategory(r.category),
        type: r.type.trim(),
        brand: r.brand?.trim() || 'Unknown',
        model: r.model?.trim() || 'Unknown',
        serialNumber: r.serial_number?.trim() || 'N/A',
        location: r.location?.trim() || null,
        status: mapStatus(r.effective_status, r.status),
        condition: mapCondition(r.condition),
        verified: Boolean(r.verified),
        specifications:
          r.specs &&
          typeof r.specs === 'object' &&
          Object.keys(r.specs).length > 0
            ? r.specs
            : null,
        details: r.details?.trim() || null,
        updatedAt: toIsoDate(r.updated_at),
        departmentName: r.department?.trim() || null,
      }));

      this.rememberEmployee(cacheKey, rows);
      return { available: true, rows };
    } catch (err) {
      this.logger.warn(
        `Failed to query scot-assets for employee (${email || empNo}): ${err instanceof Error ? err.message : String(err)}`,
      );
      this.recordFailure(err);
      return { available: false, rows: [] };
    }
  }

  async findHistoryByAssetCode(
    assetCode: string,
  ): Promise<ScotAssetsHistoryRow[]> {
    if (!this.pool || Date.now() < this.unavailableUntil) return [];
    const code = assetCode.trim();
    if (!code) return [];

    const cacheKey = code.toUpperCase();
    const cached = this.historyCache.get(cacheKey);
    if (cached && cached.expires > Date.now()) {
      return cached.rows;
    }

    try {
      const result = await this.pool.query<{
        id: string;
        event_date: Date | string | null;
        created_at: Date | string | null;
        event_type: string;
        employee_name: string | null;
        department: string | null;
        note: string | null;
      }>(
        `SELECT
           h.id,
           h.event_date,
           h.created_at,
           h.event_type,
           COALESCE(e.name, h.employee_name) AS employee_name,
           COALESCE(e.department, h.department) AS department,
           h.note
         FROM asset_history h
         JOIN assets a ON a.id = h.asset_id
         LEFT JOIN employees e ON e.id = h.employee_id
         WHERE UPPER(TRIM(a.code)) = UPPER($1)
         ORDER BY COALESCE(h.created_at, h.event_date::timestamptz) DESC
         LIMIT 200`,
        [code],
      );

      const rows = result.rows.map((r) => ({
        id: r.id,
        eventDate: toIsoDate(r.event_date),
        createdAt: toIsoDate(r.created_at) ?? toIsoDate(r.event_date),
        eventType: r.event_type,
        employeeName: r.employee_name?.trim() || null,
        department: r.department?.trim() || null,
        note: r.note?.trim() || null,
      }));
      this.rememberHistory(cacheKey, rows);
      return rows;
    } catch (err) {
      this.logger.warn(
        `Failed to query scot-assets history for ${code}: ${err instanceof Error ? err.message : String(err)}`,
      );
      this.recordFailure(err);
      return [];
    }
  }

  async getTonerInventory(): Promise<{
    available: boolean;
    stock: ScotTonerStockRow[];
    transactions: ScotTonerTransactionRow[];
  }> {
    if (!this.pool || Date.now() < this.unavailableUntil) {
      return { available: false, stock: [], transactions: [] };
    }
    if (this.tonerCache && this.tonerCache.expires > Date.now()) {
      return this.tonerCache.data;
    }

    try {
      const [stockRes, txRes] = await Promise.all([
        this.pool.query<{
          id: string;
          printer_brand: string | null;
          printer_model: string;
          toner_model: string;
          color: string;
          quantity: number;
          min_stock: number;
          storage_location: string | null;
          notes: string | null;
          updated_at: Date | string | null;
        }>(
          `SELECT id, printer_brand, printer_model, toner_model, color, quantity, min_stock, storage_location, notes, updated_at
           FROM toner_stock
           ORDER BY printer_brand ASC, printer_model ASC, color ASC
           LIMIT 500`,
        ),
        this.pool.query<{
          id: string;
          toner_id: string | null;
          printer_code: string | null;
          printer_name: string | null;
          printer_model: string;
          toner_model: string;
          color: string | null;
          tx_type: string;
          quantity: number;
          resulting_stock: number;
          department: string | null;
          recipient_name: string | null;
          performed_by: string | null;
          tx_date: Date | string | null;
          created_at: Date | string | null;
          note: string | null;
        }>(
          `SELECT id, toner_id, printer_code, printer_name, printer_model, toner_model, color, tx_type, quantity, resulting_stock, department, recipient_name, performed_by, tx_date, created_at, note
           FROM toner_transactions
           ORDER BY COALESCE(created_at, tx_date::timestamptz) DESC
           LIMIT 100`,
        ),
      ]);

      const payload = {
        available: true,
        stock: stockRes.rows.map((r) => ({
          id: r.id,
          printerBrand: r.printer_brand,
          printerModel: r.printer_model,
          tonerModel: r.toner_model,
          color: r.color,
          quantity: Number(r.quantity) || 0,
          minStock: Number(r.min_stock) || 0,
          storageLocation: r.storage_location,
          notes: r.notes,
          updatedAt: toIsoDate(r.updated_at),
        })),
        transactions: txRes.rows.map((r) => ({
          id: r.id,
          tonerId: r.toner_id,
          printerCode: r.printer_code,
          printerName: r.printer_name,
          printerModel: r.printer_model,
          tonerModel: r.toner_model,
          color: r.color,
          txType: r.tx_type,
          quantity: Number(r.quantity) || 0,
          resultingStock: Number(r.resulting_stock) || 0,
          department: r.department,
          recipientName: r.recipient_name,
          performedBy: r.performed_by,
          txDate: toIsoDate(r.tx_date),
          createdAt: toIsoDate(r.created_at),
          note: r.note,
        })),
      };
      this.tonerCache = {
        expires: Date.now() + TONER_CACHE_TTL_MS,
        data: payload,
      };
      return payload;
    } catch (err) {
      this.logger.warn(
        `Failed to query scot-assets toner inventory: ${err instanceof Error ? err.message : String(err)}`,
      );
      this.recordFailure(err);
      return { available: false, stock: [], transactions: [] };
    }
  }

  async onModuleDestroy() {
    this.employeeCache.clear();
    this.historyCache.clear();
    this.tonerCache = null;
    if (this.pool) {
      await this.pool.end().catch(() => undefined);
    }
  }

  private rememberHistory(key: string, rows: ScotAssetsHistoryRow[]) {
    if (this.historyCache.size >= CACHE_MAX) {
      const oldest = this.historyCache.keys().next().value;
      if (oldest) this.historyCache.delete(oldest);
    }
    this.historyCache.set(key, {
      expires: Date.now() + CACHE_TTL_MS,
      rows,
    });
  }

  private rememberEmployee(key: string, rows: ScotAssetsEmployeeAssetRow[]) {
    if (this.employeeCache.size >= CACHE_MAX) {
      const oldest = this.employeeCache.keys().next().value;
      if (oldest) this.employeeCache.delete(oldest);
    }
    this.employeeCache.set(key, {
      expires: Date.now() + CACHE_TTL_MS,
      rows,
    });
  }
}
