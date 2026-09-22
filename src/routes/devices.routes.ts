import { Router } from 'express';
import { deviceController } from '../controllers/device.controller';
import { datastreamController } from '../controllers/datastream.controller';
import { telemetryController } from '../controllers/telemetry.controller';
import { commandController } from '../controllers/command.controller';
import { authenticate, requirePermission } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  createDeviceSchema,
  updateDeviceSchema,
  regenerateSecretSchema,
} from '../validators/device.validator';
import {
  createDatastreamSchema,
  updateDatastreamSchema,
} from '../validators/datastream.validator';
import { createCommandSchema } from '../validators/command.validator';

const router = Router();

// Protect all device routes with authentication
router.use(authenticate);

// ─── Device Endpoints ──────────────────────────────────────────────────────
router.post(
  '/',
  requirePermission('DEVICE_CREATE'),
  validate(createDeviceSchema),
  deviceController.create,
);

router.get('/', requirePermission('DEVICE_READ'), deviceController.findAll);

router.get('/:id', requirePermission('DEVICE_READ'), deviceController.findById);

router.patch(
  '/:id',
  requirePermission('DEVICE_UPDATE'),
  validate(updateDeviceSchema),
  deviceController.update,
);

router.delete('/:id', requirePermission('DEVICE_DELETE'), deviceController.delete);

// ─── Regenerate Device Secret ──────────────────────────────────────────────
router.post(
  '/:id/regenerate-secret',
  requirePermission('DEVICE_UPDATE'),
  validate(regenerateSecretSchema),
  deviceController.regenerateSecret,
);

// ─── Datastream Endpoints (nested under device) ────────────────────────────
router.get(
  '/:deviceId/datastreams',
  requirePermission('DATASTREAM_READ'),
  datastreamController.findAll,
);

router.post(
  '/:deviceId/datastreams',
  requirePermission('DATASTREAM_MANAGE'),
  validate(createDatastreamSchema),
  datastreamController.create,
);

router.get(
  '/:deviceId/datastreams/:key',
  requirePermission('DATASTREAM_READ'),
  datastreamController.findByKey,
);

router.patch(
  '/:deviceId/datastreams/:key',
  requirePermission('DATASTREAM_MANAGE'),
  validate(updateDatastreamSchema),
  datastreamController.update,
);

router.delete(
  '/:deviceId/datastreams/:key',
  requirePermission('DATASTREAM_MANAGE'),
  datastreamController.delete,
);

// ─── Telemetry Endpoints ───────────────────────────────────────────────────
router.get(
  '/:deviceId/telemetry',
  requirePermission('TELEMETRY_READ'),
  telemetryController.getTelemetry,
);

// ─── Command Endpoints ─────────────────────────────────────────────────────
router.post(
  '/:deviceId/commands',
  requirePermission('COMMAND_CREATE'),
  validate(createCommandSchema),
  commandController.create,
);

router.get(
  '/:deviceId/commands',
  requirePermission('COMMAND_READ'),
  commandController.findAll,
);

router.get(
  '/:deviceId/commands/:commandId',
  requirePermission('COMMAND_READ'),
  commandController.findById,
);

export default router;
