import { deviceRepository } from '../../repositories/device.repository';
import { writeTelemetryPoint, flushTelemetry } from '../../config/influxdb';
import { logger } from '../../config/logger';
import { DeviceStatus } from '@prisma/client';
import { z } from 'zod';
import { broadcastToDevice } from '../../websocket/server';

const telemetryPayloadSchema = z.object({
  timestamp: z.string().datetime().optional(),
  data: z.record(z.union([z.number(), z.boolean(), z.string()])),
});

export const handleTelemetryMessage = async (deviceId: string, payloadBuffer: Buffer): Promise<void> => {
  try {
    const raw = JSON.parse(payloadBuffer.toString('utf8'));
    const parsed = telemetryPayloadSchema.safeParse(raw);

    if (!parsed.success) {
      logger.warn({ deviceId, errors: parsed.error.flatten().fieldErrors }, 'Invalid telemetry payload format');
      return;
    }

    const { timestamp, data } = parsed.data;
    const date = timestamp ? new Date(timestamp) : new Date();

    const device = await deviceRepository.findByDeviceId(deviceId);
    if (!device) {
      logger.warn({ deviceId }, 'Telemetry received for unknown device');
      return;
    }

    // Write all data points to InfluxDB
    for (const [datastream, value] of Object.entries(data)) {
      writeTelemetryPoint({
        deviceId,
        datastream,
        value,
        timestamp: date,
      });
    }

    // Flush to InfluxDB
    await flushTelemetry();

    // Update device status and lastSeenAt in PostgreSQL
    await deviceRepository.update(device.id, {
      status: DeviceStatus.ONLINE,
      lastSeenAt: date,
    });

    // Broadcast WebSocket event for real-time updates
    broadcastToDevice(deviceId, {
      type: 'telemetry.updated',
      deviceId,
      data: {
        timestamp: date.toISOString(),
        data,
      },
    });

    logger.debug({ deviceId, keys: Object.keys(data) }, 'Telemetry processed and written to InfluxDB');
  } catch (err) {
    logger.error({ err, deviceId }, 'Error handling telemetry message');
  }
};
