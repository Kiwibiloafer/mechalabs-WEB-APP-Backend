import { PrismaClient } from '@prisma/client';
import { InfluxDB, WriteApi, QueryApi } from '@influxdata/influxdb-client';
import { env } from './env';
import { logger } from './logger';

// ─────────────────────────────────────────────────────────────────────────────
// Prisma Client Singleton
// ─────────────────────────────────────────────────────────────────────────────

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      env.NODE_ENV === 'development'
        ? ['query', 'info', 'warn', 'error']
        : ['warn', 'error'],
  });

if (env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

/**
 * Connect to PostgreSQL via Prisma and verify connection.
 */
export async function connectPrisma(): Promise<void> {
  await prisma.$connect();
  logger.info('✅ PostgreSQL connected (Prisma)');
}

/**
 * Disconnect Prisma client.
 */
export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
  logger.info('PostgreSQL disconnected');
}

// ─────────────────────────────────────────────────────────────────────────────
// InfluxDB Client
// ─────────────────────────────────────────────────────────────────────────────

let _influxDB: InfluxDB | null = null;
let _writeApi: WriteApi | null = null;
let _queryApi: QueryApi | null = null;

function getInfluxDB(): InfluxDB {
  if (!_influxDB) {
    _influxDB = new InfluxDB({
      url: env.INFLUXDB_URL,
      token: env.INFLUXDB_TOKEN,
    });
  }
  return _influxDB;
}

/**
 * Returns the InfluxDB write API (singleton).
 */
export function getInfluxWriteApi(): WriteApi {
  if (!_writeApi) {
    _writeApi = getInfluxDB().getWriteApi(env.INFLUXDB_ORG, env.INFLUXDB_BUCKET, 'ms');
    _writeApi.useDefaultTags({ source: 'mechalabs-backend' });
    logger.info('✅ InfluxDB WriteApi initialized');
  }
  return _writeApi;
}

/**
 * Returns the InfluxDB query API (singleton).
 */
export function getInfluxQueryApi(): QueryApi {
  if (!_queryApi) {
    _queryApi = getInfluxDB().getQueryApi(env.INFLUXDB_ORG);
    logger.info('✅ InfluxDB QueryApi initialized');
  }
  return _queryApi;
}

/**
 * Flush and close InfluxDB write API on shutdown.
 */
export async function closeInflux(): Promise<void> {
  if (_writeApi) {
    await _writeApi.close();
    logger.info('InfluxDB write API closed');
  }
}
