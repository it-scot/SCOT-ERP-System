type PgPoolConfig = {
  connectionString: string;
  ssl?: {
    rejectUnauthorized: boolean;
    ca?: string;
  };
};

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', 'postgres']);
const ENCRYPTED_MODES = new Set(['require', 'verify-ca', 'verify-full']);

export function readSslMode(connectionString: string): string {
  try {
    return new URL(connectionString).searchParams.get('sslmode')?.trim() ?? '';
  } catch {
    return '';
  }
}

/**
 * `pg` parses `sslmode` from the URL and replaces any `ssl` option we pass.
 * For `sslmode=require` that parsed value verifies the server certificate.
 * Cloud SQL presents a certificate Node does not trust by default, so the
 * driver URL drops `sslmode` and TLS is set explicitly below.
 */
function driverConnectionString(connectionString: string): string {
  try {
    const url = new URL(connectionString);
    url.searchParams.delete('sslmode');
    return url.toString();
  } catch {
    return connectionString;
  }
}

/** Pool settings for the `pg` driver. Local URLs stay unencrypted. */
export function pgPoolConfig(connectionString: string): PgPoolConfig {
  const sslmode = readSslMode(connectionString);
  const driverUrl = driverConnectionString(connectionString);
  if (!sslmode || sslmode === 'disable') {
    return { connectionString: driverUrl };
  }

  if (sslmode === 'verify-ca' || sslmode === 'verify-full') {
    const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/g, '\n').trim();
    if (!ca) {
      throw new Error(
        'DATABASE_SSL_CA is required when DATABASE_URL uses sslmode=verify-ca or sslmode=verify-full',
      );
    }
    return {
      connectionString: driverUrl,
      ssl: { rejectUnauthorized: true, ca },
    };
  }

  if (sslmode === 'require' || sslmode === 'prefer' || sslmode === 'no-verify') {
    return {
      connectionString: driverUrl,
      ssl: { rejectUnauthorized: false },
    };
  }

  throw new Error(`Unsupported DATABASE_URL sslmode: ${sslmode}`);
}

/** Production must reach Cloud SQL with TLS, not the local Postgres 16 service. */
export function assertProductionDatabase(databaseUrl: string): void {
  let host = '';
  try {
    host = new URL(databaseUrl).hostname;
  } catch {
    throw new Error('DATABASE_URL is not a valid connection URL');
  }

  if (LOCAL_HOSTS.has(host)) {
    throw new Error(
      'Production DATABASE_URL must use the Cloud SQL address, not the local database',
    );
  }

  const sslmode = readSslMode(databaseUrl);
  if (!ENCRYPTED_MODES.has(sslmode)) {
    throw new Error(
      'Production DATABASE_URL must include sslmode=require so Cloud SQL accepts the connection',
    );
  }
}
