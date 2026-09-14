import { deviceRepository } from '../../repositories/device.repository';
import { logger } from '../../config/logger';
import { DeviceStatus } from '@prisma/client';
import { z } from 'zod';
import { broadcastToDevice } from '../../websocket/server';

const statePayloadSchema = z.object({
  status: z.nativeEnum(DeviceStatus),
  timestamp: z.string().datetime().optional(),
});

export const handleStateMessage = async (deviceId: string, payloadBuffer: Buffer): Promise<void> => {
  try {
    const raw = JSON.parse(payloadBuffer.toString('utf8'));
    const parsed = statePayloadSchema.safeParse(raw);

    if (!parsed.success) {
      logger.warn({ deviceId, errors: parsed.error.flatten().fieldErrors }, 'Invalid state payload format');
      return;
    }

    const { status } = parsed.data;
    const device = await deviceRepository.findByDeviceId(deviceId);
    if (!device) {
      logger.warn({ deviceId }, 'State message received for unknown device');
      return;
    }

    await deviceRepository.updateStatus(deviceId, status);

    // Broadcast WebSocket event for real-time updates
    broadcastToDevice(deviceId, {
      type: 'device.status',
      deviceId,
      data: { status },
    });

    logger.debug({ deviceId, status }, 'Device state updated');
  } catch (err) {
    logger.error({ err, deviceId }, 'Error handling device state message');
  }
};
