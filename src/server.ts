import app from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { connectPrisma, disconnectPrisma } from './config/database';
import { closeInflux } from './config/influxdb';
import { connectMqtt, disconnectMqtt } from './mqtt/client';
import { commandService } from './services/command.service';
import { setupWebSocket, closeWebSocket } from './websocket/server';

let timeoutInterval: NodeJS.Timeout | null = null;

async function bootstrap() {
  try {
    // 1. Database connection
    await connectPrisma();

    // 2. MQTT broker connection
    try {
      await connectMqtt();
    } catch (mqttErr) {
      logger.warn({ err: mqttErr }, 'MQTT connection failed during startup — will retry');
    }

    // 3. Periodic command timeout checker (every 10s)
    timeoutInterval = setInterval(async () => {
      try {
        await commandService.checkCommandTimeouts(30000);
      } catch (err) {
        logger.error({ err }, 'Error during command timeout check');
      }
    }, 10000);

    // 4. Start HTTP Server
    const server = app.listen(env.PORT, () => {
      logger.info(`🚀 MechaLabs Backend running on port ${env.PORT} [${env.NODE_ENV}]`);
      logger.info(`   Health: http://localhost:${env.PORT}/api/v1/health`);
      logger.info(`   WebSocket: ws://localhost:${env.PORT}/ws`);
    });

    // 5. Setup WebSocket server
    setupWebSocket(server);

    // ─── Graceful shutdown ──────────────────────────────────────────────────
    const shutdown = async (signal: string) => {
      logger.info(`Received ${signal}, shutting down gracefully...`);

      if (timeoutInterval) {
        clearInterval(timeoutInterval);
      }

      server.close(async () => {
        logger.info('HTTP server closed.');
        closeWebSocket();
        await disconnectMqtt();
        await closeInflux();
        await disconnectPrisma();
        process.exit(0);
      });

      setTimeout(() => {
        logger.error('Forced shutdown after timeout.');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    logger.error({ err }, 'Failed to start server');
    process.exit(1);
  }
}

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'Unhandled Promise Rejection');
  process.exit(1);
});

process.on('uncaughtException', (err) => {
  logger.error({ err }, 'Uncaught Exception');
  process.exit(1);
});

bootstrap();
