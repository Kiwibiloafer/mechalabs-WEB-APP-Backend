import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  // Database
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // InfluxDB
  INFLUXDB_URL: z.string().url('INFLUXDB_URL must be a valid URL'),
  INFLUXDB_TOKEN: z.string().min(1, 'INFLUXDB_TOKEN is required'),
  INFLUXDB_ORG: z.string().min(1, 'INFLUXDB_ORG is required'),
  INFLUXDB_BUCKET: z.string().min(1, 'INFLUXDB_BUCKET is required'),

  // MQTT
  MQTT_HOST: z.string().min(1, 'MQTT_HOST is required'),
  MQTT_PORT: z.coerce.number().int().positive().default(1883),
  MQTT_USERNAME: z.string().min(1, 'MQTT_USERNAME is required'),
  MQTT_PASSWORD: z.string().min(1, 'MQTT_PASSWORD is required'),

  // JWT
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  // CORS
  CORS_ORIGINS: z.string().default('http://localhost:3000,http://localhost:3001,http://localhost:5173'),

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
});

const _parsed = envSchema.safeParse(process.env);

if (!_parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(_parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = _parsed.data;

export type Env = z.infer<typeof envSchema>;
