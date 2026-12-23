import {
  assertProductionDatabase,
  pgPoolConfig,
  readDatabaseSchema,
} from './database-url';

const cloud =
  'postgresql://scot_erp:replace-with-a-long-password@203.0.113.10:5432/scot-database?schema=public&sslmode=require';

describe('Cloud SQL connection', () => {
  it('encrypts a require URL and leaves the local URL plain', () => {
    const config = pgPoolConfig(cloud);
    expect(config.ssl).toEqual({ rejectUnauthorized: false });
    expect(config).not.toHaveProperty('connectionString');
    expect(config.host).toBe('203.0.113.10');
    expect(config.database).toBe('scot-database');
    expect(readDatabaseSchema(cloud)).toBe('public');
    expect(
      pgPoolConfig(
        'postgresql://scot:scot123@localhost:5432/scot_erp?schema=public',
      ).ssl,
    ).toBeUndefined();
  });

  it('keeps a password that contains a raw percent sign', () => {
    const raw = cloud.replace(
      'replace-with-a-long-password',
      'replace-with-a-long-password%done',
    );
    const encoded = cloud.replace(
      'replace-with-a-long-password',
      'replace-with-a-long-password%40',
    );
    const mixed = cloud.replace(
      'replace-with-a-long-password',
      'replace-with-a-long-password@%done',
    );
    expect(pgPoolConfig(raw).password).toBe(
      'replace-with-a-long-password%done',
    );
    expect(pgPoolConfig(encoded).password).toBe(
      'replace-with-a-long-password@',
    );
    expect(pgPoolConfig(mixed).password).toBe(
      'replace-with-a-long-password@%done',
    );
    expect(pgPoolConfig(mixed).user).toBe('scot_erp');
    expect(pgPoolConfig(mixed).host).toBe('203.0.113.10');
  });

  it('requires the Cloud SQL certificate when verification is on', () => {
    process.env.DATABASE_SSL_CA =
      '-----BEGIN CERTIFICATE-----\\nMII\\n-----END CERTIFICATE-----';
    const verified =
      'postgresql://scot_erp:replace-with-a-long-password@203.0.113.10:5432/scot_erp?sslmode=verify-ca';
    expect(pgPoolConfig(verified).ssl).toMatchObject({
      rejectUnauthorized: true,
    });
    delete process.env.DATABASE_SSL_CA;
    expect(() => pgPoolConfig(verified)).toThrow(/DATABASE_SSL_CA/);
  });

  it('rejects a production URL that still points at Postgres 16', () => {
    expect(() =>
      assertProductionDatabase(
        'postgresql://scot:scot123@localhost:5432/scot_erp?schema=public',
      ),
    ).toThrow(/Cloud SQL/);
    expect(() =>
      assertProductionDatabase(
        'postgresql://scot_erp:replace-with-a-long-password@203.0.113.10:5432/scot_erp?schema=public',
      ),
    ).toThrow(/sslmode=require/);
    expect(() => assertProductionDatabase(cloud)).not.toThrow();
  });
});
