type PgPoolConfig = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  max?: number;
  idleTimeoutMillis?: number;
  connectionTimeoutMillis?: number;
  statement_timeout?: number;
  query_timeout?: number;
  keepAlive?: boolean;
  keepAliveInitialDelayMillis?: number;
  ssl?: {
    rejectUnauthorized: boolean;
    ca?: string;
  };
};

function readPoolMax(fallback: number): number {
  const raw = Number(process.env.DB_POOL_MAX);
  if (Number.isInteger(raw) && raw >= 5 && raw <= 40) return raw;
  return fallback;
}

const POOL_LIMITS = {
  max: 25,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 15_000,
  statement_timeout: 15_000,
  query_timeout: 20_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
} as const;

type ParsedDatabaseUrl = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  sslmode: string;
  schema: string;
};

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', 'postgres']);
const ENCRYPTED_MODES = new Set(['require', 'verify-ca', 'verify-full']);

/** Docker env files sometimes keep the surrounding quotes. */
export function normalizeDatabaseUrl(connectionString: string): string {
  return connectionString.trim().replace(/^['"]|['"]$/g, '');
}

/**
 * Decode `%40`-style sequences and leave a raw `%` in place. Node's URL parser
 * rewrites `@` as `%40`; if the password also contains `%`, a whole-string
 * decode fails and the API would otherwise send the rewritten password.
 */
function percentDecode(value: string): string {
  const escaped = value.replace(/%(?![0-9A-Fa-f]{2})/g, '%25');
  try {
    return decodeURIComponent(escaped);
  } catch {
    return escaped.replace(/%([0-9A-Fa-f]{2})/g, (match) => {
      try {
        return decodeURIComponent(match);
      } catch {
        return match;
      }
    });
  }
}

function readQueryParam(query: string, name: string): string {
  if (!query) return '';
  for (const part of query.split('&')) {
    const [key, ...rest] = part.split('=');
    if (decodeURIComponent(key) === name) {
      return percentDecode(rest.join('='));
    }
  }
  return '';
}

function parseHostPort(hostport: string): { host: string; port: number } {
  if (hostport.startsWith('[')) {
    const end = hostport.indexOf(']');
    if (end === -1) {
      throw new Error('DATABASE_URL is not a valid connection URL');
    }
    const host = hostport.slice(1, end);
    const portText = hostport.slice(end + 1).replace(/^:/, '');
    return { host, port: portText ? Number(portText) : 5432 };
  }

  const colon = hostport.lastIndexOf(':');
  if (colon === -1) {
    return { host: hostport, port: 5432 };
  }
  return {
    host: hostport.slice(0, colon),
    port: Number(hostport.slice(colon + 1)) || 5432,
  };
}

function parseDatabaseUrl(connectionString: string): ParsedDatabaseUrl {
  const raw = normalizeDatabaseUrl(connectionString);
  const scheme = raw.match(/^(postgres(?:ql)?:\/\/)/i);
  if (!scheme) {
    throw new Error('DATABASE_URL is not a valid connection URL');
  }

  const rest = raw.slice(scheme[1].length);
  const queryIndex = rest.indexOf('?');
  const withoutQuery = queryIndex === -1 ? rest : rest.slice(0, queryIndex);
  const query = queryIndex === -1 ? '' : rest.slice(queryIndex + 1);
  const slash = withoutQuery.indexOf('/');
  const authority = slash === -1 ? withoutQuery : withoutQuery.slice(0, slash);
  const database = percentDecode(
    slash === -1 ? '' : withoutQuery.slice(slash + 1),
  );
  const at = authority.lastIndexOf('@');
  const userinfo = at === -1 ? '' : authority.slice(0, at);
  const hostport = at === -1 ? authority : authority.slice(at + 1);
  const colon = userinfo.indexOf(':');
  const { host, port } = parseHostPort(hostport);

  if (!host) {
    throw new Error('DATABASE_URL is not a valid connection URL');
  }

  return {
    host,
    port,
    user: percentDecode(colon === -1 ? userinfo : userinfo.slice(0, colon)),
    password: percentDecode(colon === -1 ? '' : userinfo.slice(colon + 1)),
    database,
    sslmode: readQueryParam(query, 'sslmode').trim(),
    schema: readQueryParam(query, 'schema').trim() || 'public',
  };
}

export function readSslMode(connectionString: string): string {
  try {
    return parseDatabaseUrl(connectionString).sslmode;
  } catch {
    return '';
  }
}

export function readDatabaseSchema(connectionString: string): string {
  try {
    return parseDatabaseUrl(connectionString).schema;
  } catch {
    return 'public';
  }
}

/**
 * Build a `pg.PoolConfig` pointing to a sibling database on the same server
 * (same host, port, user, password, and TLS settings) — e.g. `biosecurity-boot`.
 */
export function pgPoolConfigForDatabase(
  connectionString: string,
  databaseName: string,
): PgPoolConfig {
  const base = pgPoolConfig(connectionString);
  const trimmed = databaseName.trim();
  if (!trimmed) {
    throw new Error('Target database name must not be empty');
  }
  return {
    ...base,
    database: trimmed,
    max: 5,
  };
}

/**
 * Pass host, user, and TLS as separate fields. `pg` re-reads `sslmode` from a
 * connection string and then verifies the server certificate. Cloud SQL uses a
 * certificate Node does not trust by default, which matches libpq
 * `sslmode=require`: encrypt the session and do not require that check.
 */
export function pgPoolConfig(connectionString: string): PgPoolConfig {
  const parsed = parseDatabaseUrl(connectionString);
  if (!parsed.database) {
    throw new Error('DATABASE_URL must include a host and a database name');
  }

  const config: PgPoolConfig = {
    host: parsed.host,
    port: parsed.port,
    user: parsed.user,
    password: parsed.password,
    database: parsed.database,
    ...POOL_LIMITS,
    max: readPoolMax(POOL_LIMITS.max),
  };

  const sslmode = parsed.sslmode;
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

  if (
    sslmode === 'require' ||
    sslmode === 'prefer' ||
    sslmode === 'no-verify'
  ) {
    return {
      ...config,
      ssl: { rejectUnauthorized: false },
    };
  }

  throw new Error(`Unsupported DATABASE_URL sslmode: ${sslmode}`);
}

/** Production must reach Cloud SQL with TLS, not the local Postgres 16 service. */
export function assertProductionDatabase(databaseUrl: string): void {
  const parsed = parseDatabaseUrl(databaseUrl);

  if (LOCAL_HOSTS.has(parsed.host)) {
    throw new Error(
      'Production DATABASE_URL must use the Cloud SQL address, not the local database',
    );
  }

  if (!ENCRYPTED_MODES.has(parsed.sslmode)) {
    throw new Error(
      'Production DATABASE_URL must include sslmode=require so Cloud SQL accepts the connection',
    );
  }
}
