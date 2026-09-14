import { datastreamRepository } from '../repositories/datastream.repository';
import { deviceService } from './device.service';
import { CreateDatastreamInput, UpdateDatastreamInput } from '../validators/datastream.validator';
import { AppError } from '../errors/AppError';
import { Datastream } from '@prisma/client';

export const datastreamService = {
  async findAllByDevice(idOrDeviceId: string, userId: string, role: string): Promise<Datastream[]> {
    const device = await deviceService.findByIdOrDeviceId(idOrDeviceId, userId, role);
    return datastreamRepository.findAllByDevice(device.id);
  },

  async findByKey(
    idOrDeviceId: string,
    key: string,
    userId: string,
    role: string,
  ): Promise<Datastream> {
    const device = await deviceService.findByIdOrDeviceId(idOrDeviceId, userId, role);
    const datastream = await datastreamRepository.findByDeviceAndKey(device.id, key);

    if (!datastream) {
      throw AppError.notFound(`Datastream with key '${key}' not found`, 'DATASTREAM_NOT_FOUND');
    }

    return datastream;
  },

  async create(
    idOrDeviceId: string,
    userId: string,
    role: string,
    input: CreateDatastreamInput,
  ): Promise<Datastream> {
    const device = await deviceService.findByIdOrDeviceId(idOrDeviceId, userId, role);

    const existing = await datastreamRepository.findByDeviceAndKey(device.id, input.key);
    if (existing) {
      throw AppError.conflict(
        `Datastream with key '${input.key}' already exists for this device`,
        'DATASTREAM_ALREADY_EXISTS',
      );
    }

    return datastreamRepository.create({
      deviceId: device.id,
      ...input,
    });
  },

  async update(
    idOrDeviceId: string,
    key: string,
    userId: string,
    role: string,
    input: UpdateDatastreamInput,
  ): Promise<Datastream> {
    const datastream = await this.findByKey(idOrDeviceId, key, userId, role);
    return datastreamRepository.update(datastream.id, input);
  },

  async delete(idOrDeviceId: string, key: string, userId: string, role: string): Promise<void> {
    const datastream = await this.findByKey(idOrDeviceId, key, userId, role);
    await datastreamRepository.delete(datastream.id);
  },
};
