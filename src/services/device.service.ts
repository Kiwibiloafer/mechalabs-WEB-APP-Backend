import crypto from 'crypto';
import { deviceRepository } from '../repositories/device.repository';
import { CreateDeviceInput, UpdateDeviceInput } from '../validators/device.validator';
import { hashPassword } from '../utils/password';
import { AppError } from '../errors/AppError';
import { Device } from '@prisma/client';

export const deviceService = {
  async create(userId: string, input: CreateDeviceInput) {
    const deviceId =
      input.deviceId || `DEV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const existing = await deviceRepository.findByDeviceId(deviceId);
    if (existing) {
      throw AppError.conflict(
        `Device with ID '${deviceId}' already exists`,
        'DEVICE_ALREADY_EXISTS',
      );
    }

    const device = await deviceRepository.create({
      deviceId,
      name: input.name,
      description: input.description,
      firmwareVersion: input.firmwareVersion,
      ownerId: userId,
    });

    const plainSecret = `sec_${crypto.randomBytes(16).toString('hex')}`;
    const secretHash = await hashPassword(plainSecret);
    await deviceRepository.upsertCredential(device.id, secretHash);

    return {
      device,
      credentials: {
        deviceId: device.deviceId,
        deviceSecret: plainSecret,
      },
    };
  },

  async findAll(userId: string, _role: string, params: { skip?: number; take?: number } = {}) {
    return deviceRepository.findAllByOwner(userId, params);
  },

  async findByIdOrDeviceId(
    idOrDeviceId: string,
    userId: string,
    role: string,
  ): Promise<Device> {
    const device =
      (await deviceRepository.findById(idOrDeviceId)) ||
      (await deviceRepository.findByDeviceId(idOrDeviceId));

    if (!device) {
      throw AppError.notFound('Device not found', 'DEVICE_NOT_FOUND');
    }

    if (device.ownerId !== userId && role !== 'ADMIN') {
      throw AppError.forbidden(
        'You do not have permission to access this device',
        'FORBIDDEN',
      );
    }

    return device;
  },

  async update(
    idOrDeviceId: string,
    userId: string,
    role: string,
    input: UpdateDeviceInput,
  ): Promise<Device> {
    const device = await this.findByIdOrDeviceId(idOrDeviceId, userId, role);
    return deviceRepository.update(device.id, input);
  },

  async delete(idOrDeviceId: string, userId: string, role: string): Promise<void> {
    const device = await this.findByIdOrDeviceId(idOrDeviceId, userId, role);
    await deviceRepository.delete(device.id);
  },
};
