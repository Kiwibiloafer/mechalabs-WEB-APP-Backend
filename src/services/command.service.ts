import { commandRepository } from '../repositories/command.repository';
import { datastreamRepository } from '../repositories/datastream.repository';
import { deviceService } from './device.service';
import { publishCommand } from '../mqtt/client';
import { AppError } from '../errors/AppError';
import { Command, CommandStatus, DatastreamDirection } from '@prisma/client';
import { logger } from '../config/logger';
import { broadcastToDevice } from '../websocket/server';

export const commandService = {
  async sendCommand(
    idOrDeviceId: string,
    userId: string,
    role: string,
    input: { datastream: string; value: string | number | boolean },
  ): Promise<Command> {
    const device = await deviceService.findByIdOrDeviceId(idOrDeviceId, userId, role);

    const datastream = await datastreamRepository.findByDeviceAndKey(
      device.id,
      input.datastream,
    );
    if (!datastream) {
      throw AppError.notFound(
        `Datastream with key '${input.datastream}' not found on device`,
        'DATASTREAM_NOT_FOUND',
      );
    }

    if (datastream.direction === DatastreamDirection.READ) {
      throw AppError.badRequest(
        `Datastream '${input.datastream}' is read-only and does not accept commands`,
        'DATASTREAM_READ_ONLY',
      );
    }

    // 1. Create command in PostgreSQL with status PENDING
    const command = await commandRepository.create({
      deviceId: device.id,
      datastreamId: datastream.id,
      value: String(input.value),
    });

    // 2. Publish to MQTT
    try {
      await publishCommand(device.deviceId, {
        commandId: command.id,
        datastream: datastream.key,
        value: input.value,
        timestamp: new Date().toISOString(),
      });

      // 3. Update status to SENT
      const updated = await commandRepository.updateStatus(command.id, CommandStatus.SENT);
      
      // Broadcast WebSocket event for real-time updates
      broadcastToDevice(device.deviceId, {
        type: 'command.updated',
        deviceId: device.deviceId,
        data: {
          commandId: updated.id,
          status: updated.status,
          datastream: datastream.key,
          value: input.value,
        },
      });
      
      return updated;
    } catch (err) {
      logger.error({ err, commandId: command.id }, 'Failed to publish command to MQTT broker');
      // Command remains PENDING or can be marked FAILED if broker unreachable
      return command;
    }
  },

  async getCommands(
    idOrDeviceId: string,
    userId: string,
    role: string,
    params: { skip?: number; take?: number; status?: CommandStatus } = {},
  ): Promise<{ commands: Command[]; total: number }> {
    const device = await deviceService.findByIdOrDeviceId(idOrDeviceId, userId, role);
    return commandRepository.findAllByDevice(device.id, params);
  },

  async getCommandById(
    idOrDeviceId: string,
    commandId: string,
    userId: string,
    role: string,
  ): Promise<Command> {
    const device = await deviceService.findByIdOrDeviceId(idOrDeviceId, userId, role);
    const command = await commandRepository.findById(commandId);

    if (!command || command.deviceId !== device.id) {
      throw AppError.notFound('Command not found', 'COMMAND_NOT_FOUND');
    }

    return command;
  },

  async checkCommandTimeouts(timeoutMs = 30000): Promise<number> {
    const cutoff = new Date(Date.now() - timeoutMs);
    const staleCommands = await commandRepository.findStale(cutoff);

    for (const cmd of staleCommands) {
      await commandRepository.updateStatus(cmd.id, CommandStatus.TIMEOUT);
    }

    if (staleCommands.length > 0) {
      logger.info({ timedOutCount: staleCommands.length }, 'Marked stale commands as TIMEOUT');
    }

    return staleCommands.length;
  },
};
