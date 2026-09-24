import { Datastream, DataType, DatastreamCategory, DatastreamDirection } from '@prisma/client';
import { prisma } from '../config/database';

export const datastreamRepository = {
  /**
   * Find all datastreams for a given device.
   */
  async findAllByDevice(deviceId: string): Promise<Datastream[]> {
    return prisma.datastream.findMany({
      where: { deviceId },
      orderBy: { createdAt: 'asc' },
    });
  },

  /**
   * Find a single datastream by its UUID.
   */
  async findById(id: string): Promise<Datastream | null> {
    return prisma.datastream.findUnique({ where: { id } });
  },

  /**
   * Find datastream by deviceId + key (unique constraint).
   */
  async findByDeviceAndKey(deviceId: string, key: string): Promise<Datastream | null> {
    return prisma.datastream.findUnique({
      where: { deviceId_key: { deviceId, key } },
    });
  },

  /**
   * Create a new datastream for a device.
   * Backend requires no code changes — datastream is fully dynamic.
   */
  async create(data: {
    deviceId: string;
    key: string;
    name: string;
    dataType: DataType;
    unit?: string | null;
    category: DatastreamCategory;
    direction: DatastreamDirection;
    minValue?: number | null;
    maxValue?: number | null;
  }): Promise<Datastream> {
    return prisma.datastream.create({ data });
  },

  /**
   * Update datastream metadata.
   */
  async update(
    id: string,
    data: Partial<Pick<Datastream, 'name' | 'unit' | 'category' | 'direction' | 'minValue' | 'maxValue' | 'isActive'>>,
  ): Promise<Datastream> {
    return prisma.datastream.update({ where: { id }, data });
  },

  /**
   * Delete a datastream.
   * Cascades by deleting all associated commands first to avoid FK constraint.
   */
  async delete(id: string): Promise<void> {
    // Delete associated commands first (FK: commands.datastreamId → datastreams.id)
    await prisma.command.deleteMany({ where: { datastreamId: id } });
    await prisma.datastream.delete({ where: { id } });
  },
};
