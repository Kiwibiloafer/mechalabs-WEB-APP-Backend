import { commandRepository } from '../../repositories/command.repository';
import { deviceRepository } from '../../repositories/device.repository';
import { logger } from '../../config/logger';
import { CommandStatus } from '@prisma/client';
import { z } from 'zod';
import { broadcastToDevice } from '../../websocket/server';

const ackPayloadSchema = z.object({
  commandId: z.string().uuid(),
  status: z.enum(['SUCCESS', 'FAILED']),
  // Accept ISO string or Unix number (from Arduino NTP/millis)
  timestamp: z.union([z.string().datetime(), z.number()]).optional(),
});

export const handleAckMessage = async (deviceId: string, payloadBuffer: Buffer): Promise<void> => {
  try {
    const raw = JSON.parse(payloadBuffer.toString('utf8'));
    const parsed = ackPayloadSchema.safeParse(raw);

    if (!parsed.success) {
      logger.warn({ deviceId, errors: parsed.error.flatten().fieldErrors }, 'Invalid ACK payload format');
      return;
    }

    const { commandId, status } = parsed.data;
    const command = await commandRepository.findById(commandId);
    if (!command) {
      logger.warn({ commandId, deviceId }, 'ACK received for unknown command');
      return;
    }

    const device = await deviceRepository.findById(command.deviceId);
    if (!device) {
      logger.warn({ commandId, deviceId }, 'Command belongs to unknown device');
      return;
    }

    const nextStatus = status === 'SUCCESS' ? CommandStatus.SUCCESS : CommandStatus.FAILED;
    await commandRepository.updateStatus(commandId, nextStatus);

    // Broadcast WebSocket event for real-time updates
    broadcastToDevice(device.deviceId, {
      type: 'command.updated',
      deviceId: device.deviceId,
      data: {
        commandId: command.id,
        status: nextStatus,
        datastream: (command as any).datastream?.key,
        value: command.value,
      },
    });

    logger.debug({ commandId, deviceId, status: nextStatus }, 'Command status updated by device ACK');
  } catch (err) {
    logger.error({ err, deviceId }, 'Error handling command ACK message');
  }
};
