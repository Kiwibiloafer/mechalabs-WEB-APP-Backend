import { Router, Request, Response } from 'express';

const router = Router();

/**
 * GET /api/v1/health
 * Health check endpoint — used by Docker healthchecks and monitoring.
 */
router.get('/', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    },
  });
});

export default router;
