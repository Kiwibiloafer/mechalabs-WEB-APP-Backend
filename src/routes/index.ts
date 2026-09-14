import { Router } from 'express';
import healthRouter from './health.routes';

const router = Router();

// ─── Health check ──────────────────────────────────────────────────────────
router.use('/health', healthRouter);

// ─── Future routes (Phase 4+) will be mounted here ────────────────────────
// router.use('/auth', authRouter);
// router.use('/users', usersRouter);
// router.use('/devices', devicesRouter);

export default router;
