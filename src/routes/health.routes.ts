import { Router, Request, Response } from 'express';
import { getMqttClient } from '../mqtt/client';
import { prisma } from '../config/database';

const router = Router();

/**
 * GET /api/v1/health
 * Health check endpoint — used by Docker healthchecks, monitoring, and dashboard.
 */
router.get('/', async (_req: Request, res: Response) => {
  let dbStatus = 'connected';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbStatus = 'disconnected';
  }

  const mqttClient = getMqttClient();
  const mqttStatus = mqttClient && mqttClient.connected ? 'connected' : 'disconnected';

  res.json({
    success: true,
    data: {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      services: {
        api: 'operational',
        database: dbStatus,
        mqtt: mqttStatus,
      },
    },
  });
});

export default router;
