type PgPoolConfig = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl?: {
    rejectUnauthorized: boolean;
    ca?: string;
  };
};

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', 'postgres']);
const ENCRYPTED_MODES = new Set(['require', 'verify-ca', 'verify-full']);

/** Docker env files sometimes keep the surrounding quotes. */
export function normalizeDatabaseUrl(connectionString: string): string {
  return connectionString.trim().replace(/^['"]|['"]$/g, '');
}

function parseDatabaseUrl(connectionString: string): URL {
  try {
    return new URL(normalizeDatabaseUrl(connectionString));
  } catch {
    throw new Error('DATABASE_URL is not a valid connection URL');
  }
}

/**
 * URL passwords may contain a raw `%`. `decodeURIComponent` throws on that,
 * while a correctly encoded sequence such as `%40` still needs decoding.
 */
function decodeUrlPart(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function readSslMode(connectionString: string): string {
  try {
    return (
      parseDatabaseUrl(connectionString).searchParams.get('sslmode')?.trim() ??
      ''
    );
  } catch {
    return '';
  }
}

export function readDatabaseSchema(connectionString: string): string {
  try {
    return (
      parseDatabaseUrl(connectionString).searchParams.get('schema')?.trim() ||
      'public'
    );
  } catch {
    return 'public';
  }
}

/**
 * Pass host, user, and TLS as separate fields. `pg` re-reads `sslmode` from a
 * connection string and then verifies the server certificate. Cloud SQL uses a
 * certificate Node does not trust by default, which matches libpq
 * `sslmode=require`: encrypt the session and do not require that check.
 */
export function pgPoolConfig(connectionString: string): PgPoolConfig {
  const url = parseDatabaseUrl(connectionString);
  const database = decodeUrlPart(url.pathname.replace(/^\//, ''));
  if (!url.hostname || !database) {
    throw new Error('DATABASE_URL must include a host and a database name');
  }

  const config: PgPoolConfig = {
    host: url.hostname,
    port: url.port ? Number(url.port) : 5432,
    user: decodeUrlPart(url.username),
    password: decodeUrlPart(url.password),
    database,
  };

  const sslmode = url.searchParams.get('sslmode')?.trim() ?? '';
  if (!sslmode || sslmode === 'disable') {
    return config;
  }

  if (sslmode === 'verify-ca' || sslmode === 'verify-full') {
    const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/g, '\n').trim();
    if (!ca) {
      throw new Error(
        'DATABASE_SSL_CA is required when DATABASE_URL uses sslmode=verify-ca or sslmode=verify-full',
      );
    }
    return {
      ...config,
      ssl: { rejectUnauthorized: true, ca },
    };
  }

  if (sslmode === 'require' || sslmode === 'prefer' || sslmode === 'no-verify') {
    return {
      ...config,
      ssl: { rejectUnauthorized: false },
    };
  }

  throw new Error(`Unsupported DATABASE_URL sslmode: ${sslmode}`);
}

/** Production must reach Cloud SQL with TLS, not the local Postgres 16 service. */
export function assertProductionDatabase(databaseUrl: string): void {
  const url = parseDatabaseUrl(databaseUrl);

  if (LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(
      'Production DATABASE_URL must use the Cloud SQL address, not the local database',
    );
  }

  const sslmode = url.searchParams.get('sslmode')?.trim() ?? '';
  if (!ENCRYPTED_MODES.has(sslmode)) {
    throw new Error(
      'Production DATABASE_URL must include sslmode=require so Cloud SQL accepts the connection',
    );
  }
}
