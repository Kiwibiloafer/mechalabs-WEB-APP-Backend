import { Device, DeviceStatus, Datastream } from '@prisma/client';
import { prisma } from '../config/database';

export type DeviceWithDatastreams = Device & {
  datastreams: Datastream[];
};

export const deviceRepository = {
  /**
   * Find a device by its internal UUID.
   */
  async findById(id: string): Promise<Device | null> {
    return prisma.device.findUnique({ where: { id } });
  },

  /**
   * Find a device by its human-readable deviceId (MQTT identifier).
   */
  async findByDeviceId(deviceId: string): Promise<Device | null> {
    return prisma.device.findUnique({ where: { deviceId } });
  },

  /**
   * Find a device by deviceId and verify it belongs to the given owner.
   */
  async findByDeviceIdAndOwner(deviceId: string, ownerId: string): Promise<Device | null> {
    return prisma.device.findFirst({ where: { deviceId, ownerId } });
  },

  /**
   * List all devices belonging to a user.
   */
  async findAllByOwner(
    ownerId: string,
    params: { skip?: number; take?: number } = {},
  ): Promise<{ devices: Device[]; total: number }> {
    const [devices, total] = await Promise.all([
      prisma.device.findMany({
        where: { ownerId },
        orderBy: { createdAt: 'desc' },
        ...params,
      }),
      prisma.device.count({ where: { ownerId } }),
    ]);
    return { devices, total };
  },

  /**
   * List ALL devices across all users (admin view) with owner info.
   */
  async findAllWithOwner(params: { skip?: number; take?: number } = {}) {
    const [devices, total] = await Promise.all([
      prisma.device.findMany({
        ...params,
        include: {
          owner: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.device.count(),
    ]);
    return { devices, total };
  },

  /**
   * Create a new device.
   */
  async create(data: {
    deviceId: string;
    name: string;
    description?: string;
    ownerId: string;
    firmwareVersion?: string;
  }): Promise<Device> {
    return prisma.device.create({ data });
  },

  /**
   * Update device metadata.
   */
  async update(
    id: string,
    data: Partial<Pick<Device, 'name' | 'description' | 'firmwareVersion' | 'status' | 'lastSeenAt'>>,
  ): Promise<Device> {
    return prisma.device.update({ where: { id }, data });
  },

  /**
   * Update device online/offline status.
   */
  async updateStatus(deviceId: string, status: DeviceStatus): Promise<void> {
    await prisma.device.update({
      where: { deviceId },
      data: { status, lastSeenAt: new Date() },
    });
  },

  /**
   * Delete a device.
   */
  async delete(id: string): Promise<void> {
    await prisma.device.delete({ where: { id } });
  },

  // ─── Device Credentials ─────────────────────────────────────────────────

  /**
   * Store device MQTT credentials (hashed).
   */
  async upsertCredential(deviceId: string, secretHash: string) {
    return prisma.deviceCredential.upsert({
      where: { deviceId },
      update: { secretHash },
      create: { deviceId, secretHash },
    });
  },

  /**
   * Get device credential for authentication.
   * NOTE: Never return this from API responses.
   */
  async findCredentialByDeviceId(deviceId: string) {
    return prisma.deviceCredential.findUnique({ where: { deviceId } });
  },
};
