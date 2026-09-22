import { Router } from 'express';
import healthRouter from './health.routes';

import authRouter from './auth.routes';
import devicesRouter from './devices.routes';
import adminRouter from './admin.routes';

const router = Router();

// ─── Health check ──────────────────────────────────────────────────────────
router.use('/health', healthRouter);

// ─── Auth routes ───────────────────────────────────────────────────────────
router.use('/auth', authRouter);

// ─── Device & Datastream routes ───────────────────────────────────────────
router.use('/devices', devicesRouter);

// ─── Admin routes (ADMIN role only) ───────────────────────────────────────
router.use('/admin', adminRouter);

export default router;
