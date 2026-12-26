import {
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Pool, type PoolClient, type QueryResult } from 'pg';
import { pgPoolConfig, pgPoolConfigForDatabase } from '../config/database-url';

const DEFAULT_LIBRARY_DB = 'scot-library';
const CONNECT_COOLDOWN_MS = 60_000;
const QUERY_COOLDOWN_MS = 15_000;

/**
 * Connector for the dedicated `scot-library` PostgreSQL database on the same
 * Cloud SQL instance as `DATABASE_URL` (or an explicit `LIBRARY_DATABASE_URL`).
 */
@Injectable()
export class LibraryDbService implements OnModuleDestroy {
  private readonly logger = new Logger(LibraryDbService.name);
  private pool: Pool | null = null;
  private unavailableUntil = 0;

  constructor() {
    this.initPool();
  }

  private attachErrorHandler(pool: Pool) {
    pool.on('error', (err) => {
      this.logger.warn(
        `SCOT Library DB idle pool error: ${err instanceof Error ? err.message : String(err)}`,
      );
      this.unavailableUntil = Date.now() + QUERY_COOLDOWN_MS;
    });
  }

  private recordFailure(err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const code =
      err && typeof err === 'object'
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    const isConnError =
      /ECONNREFUSED|ETIMEDOUT|ENOTFOUND|password authentication|no pg_hba/i.test(
        msg,
      ) || code.startsWith('08');
    if (isConnError || code === '57014' || code === '53300') {
      this.unavailableUntil =
        Date.now() + (isConnError ? CONNECT_COOLDOWN_MS : QUERY_COOLDOWN_MS);
    }
  }

  private initPool() {
    const explicitUrl = process.env.LIBRARY_DATABASE_URL?.trim();
    const explicitDbName = process.env.LIBRARY_DB_NAME?.trim();
    const mainUrl = process.env.DATABASE_URL?.trim();

    const poolMax = Math.max(
      2,
      Math.min(10, Number(process.env.LIBRARY_DB_POOL_MAX ?? 4) || 4),
    );

    if (explicitUrl) {
      try {
        this.pool = new Pool({
          ...pgPoolConfig(explicitUrl),
          max: poolMax,
          connectionTimeoutMillis: 5_000,
          idleTimeoutMillis: 30_000,
          statement_timeout: 10_000,
          query_timeout: 15_000,
        });
        this.attachErrorHandler(this.pool);
        this.logger.log('SCOT Library DB configured via LIBRARY_DATABASE_URL');
        return;
      } catch (err) {
        this.logger.warn(
          `Invalid LIBRARY_DATABASE_URL: ${err instanceof Error ? err.message : String(err)}`,
        );
        return;
      }
    }

    const shouldAutoConnect =
      Boolean(explicitDbName) || process.env.NODE_ENV === 'production';

    if (!shouldAutoConnect || !mainUrl) {
      return;
    }

    const dbName = explicitDbName || DEFAULT_LIBRARY_DB;
    try {
      this.pool = new Pool({
        ...pgPoolConfigForDatabase(mainUrl, dbName),
        max: poolMax,
        connectionTimeoutMillis: 5_000,
        idleTimeoutMillis: 30_000,
        statement_timeout: 10_000,
        query_timeout: 15_000,
      });
      this.attachErrorHandler(this.pool);
      this.logger.log(
        `SCOT Library DB configured on same server (database=${dbName})`,
      );
    } catch (err) {
      this.logger.warn(
        `Could not configure SCOT Library DB (${dbName}): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  isConfigured(): boolean {
    return this.pool !== null;
  }

  private requirePool(): Pool {
    if (!this.pool) {
      throw new ServiceUnavailableException(
        'Library database (scot-library) is not configured',
      );
    }
    if (Date.now() < this.unavailableUntil) {
      throw new ServiceUnavailableException(
        'Library database is temporarily unavailable. Please try again shortly.',
      );
    }
    return this.pool;
  }

  async query<R = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<R>> {
    try {
      return await this.requirePool().query<R>(text, values);
    } catch (err) {
      this.recordFailure(err);
      throw err;
    }
  }

  async withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    let client: PoolClient;
    try {
      client = await this.requirePool().connect();
    } catch (err) {
      this.recordFailure(err);
      throw err;
    }
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      this.recordFailure(err);
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async onModuleDestroy() {
    if (this.pool) {
      await this.pool.end().catch(() => undefined);
    }
  }
}
