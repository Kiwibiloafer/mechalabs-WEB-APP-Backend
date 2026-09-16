import pino from 'pino';
import { env } from './env';
import { redactObject } from '../utils/log-redaction';

const isDev = env.NODE_ENV === 'development';

export const logger = pino({
  level: isDev ? 'debug' : 'info',
  transport: isDev
    ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      }
    : undefined,
  serializers: {
    req: (req: any) => {
      return {
        method: req.method,
        url: req.url,
        headers: redactObject(req.headers),
        query: redactObject(req.query),
        body: redactObject(req.body),
      };
    },
    err: (err: any) => {
      const redactedErr = redactObject(err) as Record<string, unknown>;
      return {
        message: err.message,
        stack: err.stack,
        ...redactedErr,
      };
    },
  },
  redact: {
    // Never log sensitive fields (additional fallback protection)
    paths: [
      'password',
      'passwordHash',
      'secret',
      'token',
      'accessToken',
      'refreshToken',
      'authorization',
      'req.headers.authorization',
      'mqttPassword',
    ],
    censor: '[REDACTED]',
  },
});
