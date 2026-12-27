import { Logger } from '@nestjs/common';
import { assertProductionDatabase } from './database-url';

export type AppEnv = {
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
  databaseUrl: string;
  corsOrigins: string[];
  bodySizeLimit: string;
  maxImportFileSizeMB: number;
  logLevel: 'fatal' | 'error' | 'warn' | 'log' | 'debug' | 'verbose';
  clamavHost: string | null;
  clamavPort: number;
  internalApiSecret: string | null;
  googleClientId: string | null;
  googleClientSecret: string | null;
  googleOAuthRedirectUri: string;
  googleAllowedDomain: string | null;
  workspaceTokenEncryptionKey: string | null;
  frontendUrl: string;
};

const LOG_LEVELS = [
  'fatal',
  'error',
  'warn',
  'log',
  'debug',
  'verbose',
] as const;

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function parsePort(raw: string | undefined): number {
  const value = raw?.trim() || '3001';
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${value}`);
  }
  return port;
}

function parseCorsOrigins(raw: string | undefined): string[] {
  const value = raw?.trim() || 'http://localhost:3000';
  const origins = value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (origins.length === 0) {
    throw new Error('CORS_ORIGINS must list at least one origin');
  }
  return origins;
}

function parseBodySizeLimit(raw: string | undefined): string {
  const value = raw?.trim() || '12mb';
  if (!/^\d+(\.\d+)?(b|kb|mb|gb)$/i.test(value)) {
    throw new Error(
      `Invalid BODY_SIZE_LIMIT: ${value} (use e.g. 12mb, 1mb, 512kb)`,
    );
  }
  return value.toLowerCase();
}

function parsePositiveNumber(
  name: string,
  raw: string | undefined,
  fallback: number,
): number {
  const value = raw?.trim();
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${name}: ${value}`);
  }
  return parsed;
}

function parseNodeEnv(raw: string | undefined): AppEnv['nodeEnv'] {
  const value = (raw?.trim() || 'development').toLowerCase();
  if (value === 'development' || value === 'production' || value === 'test') {
    return value;
  }
  throw new Error(`Invalid NODE_ENV: ${raw}`);
}

function parseLogLevel(
  raw: string | undefined,
  nodeEnv: AppEnv['nodeEnv'],
): AppEnv['logLevel'] {
  const fallback = nodeEnv === 'production' ? 'warn' : 'log';
  const value = (raw?.trim() || fallback).toLowerCase();
  if ((LOG_LEVELS as readonly string[]).includes(value)) {
    return value as AppEnv['logLevel'];
  }
  throw new Error(`Invalid LOG_LEVEL: ${raw} (use ${LOG_LEVELS.join(', ')})`);
}

/** Nest Logger levels at or above the configured threshold. */
export function nestLogLevels(
  level: AppEnv['logLevel'],
): Array<'fatal' | 'error' | 'warn' | 'log' | 'debug' | 'verbose'> {
  const order = ['verbose', 'debug', 'log', 'warn', 'error', 'fatal'] as const;
  const minIndex = order.indexOf(level);
  return order.slice(minIndex);
}

let cached: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cached) return cached;

  const nodeEnv = parseNodeEnv(process.env.NODE_ENV);
  const clamavHost = process.env.CLAMAV_HOST?.trim() || null;
  const clamavPort = Number(process.env.CLAMAV_PORT?.trim() || '3310');
  if (nodeEnv === 'production' && !clamavHost) {
    throw new Error('CLAMAV_HOST is required in production');
  }
  if (!Number.isInteger(clamavPort) || clamavPort < 1 || clamavPort > 65535) {
    throw new Error(`Invalid CLAMAV_PORT: ${process.env.CLAMAV_PORT}`);
  }
  const port = parsePort(process.env.PORT);
  const corsOrigins = parseCorsOrigins(process.env.CORS_ORIGINS);
  const frontendUrl = (
    process.env.FRONTEND_URL?.trim() ||
    corsOrigins[0] ||
    'http://localhost:3000'
  ).replace(/\/+$/, '');
  const googleOAuthRedirectUri =
    process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim() ||
    `http://localhost:${port}/api/workspace/google/callback`;
  const googleAllowedDomain =
    process.env.GOOGLE_ALLOWED_DOMAIN?.trim().replace(/^@+/, '').toLowerCase() ||
    null;

  const env: AppEnv = {
    nodeEnv,
    port,
    databaseUrl: requireEnv('DATABASE_URL'),
    corsOrigins,
    bodySizeLimit: parseBodySizeLimit(process.env.BODY_SIZE_LIMIT),
    maxImportFileSizeMB: parsePositiveNumber(
      'MAX_IMPORT_FILE_SIZE_MB',
      process.env.MAX_IMPORT_FILE_SIZE_MB,
      2,
    ),
    logLevel: parseLogLevel(process.env.LOG_LEVEL, nodeEnv),
    clamavHost,
    clamavPort,
    internalApiSecret: process.env.INTERNAL_API_SECRET?.trim() || null,
    googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || null,
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || null,
    googleOAuthRedirectUri,
    googleAllowedDomain,
    workspaceTokenEncryptionKey:
      process.env.WORKSPACE_TOKEN_ENCRYPTION_KEY?.trim() || null,
    frontendUrl,
  };

  cached = env;
  return env;
}

export function validateEnvOnStartup(): AppEnv {
  const logger = new Logger('Env');
  const env = getEnv();
  if (env.nodeEnv === 'production' && env.databaseUrl.includes('scot123')) {
    throw new Error(
      'Refusing to start in production with the local demo database password',
    );
  }
  if (env.nodeEnv === 'production') {
    assertProductionDatabase(env.databaseUrl);
  }
  if (
    env.nodeEnv === 'production' &&
    env.corsOrigins.every((origin) => /localhost|127\.0\.0\.1/.test(origin))
  ) {
    logger.warn(
      'CORS_ORIGINS only allows localhost. Set the public site URL before exposing this API.',
    );
  }

  logger.log(
    `Environment OK (NODE_ENV=${env.nodeEnv}, PORT=${env.port}, CORS=${env.corsOrigins.join(', ')}, BODY_SIZE_LIMIT=${env.bodySizeLimit}, CLAMAV=${env.clamavHost ? `${env.clamavHost}:${env.clamavPort}` : 'off'})`,
  );
  return env;
}
