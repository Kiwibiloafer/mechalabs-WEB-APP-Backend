import { User, Role, Permission } from '@prisma/client';
import { prisma } from '../config/database';

export type UserWithRole = User & {
  role: Role & {
    permissions: Array<{
      permission: Permission;
    }>;
  };
};

export const userRepository = {
  /**
   * Find a user by ID with role and permissions.
   */
  async findById(id: string): Promise<UserWithRole | null> {
    return prisma.user.findUnique({
      where: { id },
      include: {
        role: {
          include: {
            permissions: { include: { permission: true } },
          },
        },
      },
    });
  },

  /**
   * Find a user by email (used for login — includes passwordHash).
   */
  async findByEmail(email: string): Promise<UserWithRole | null> {
    return prisma.user.findUnique({
      where: { email },
      include: {
        role: {
          include: {
            permissions: { include: { permission: true } },
          },
        },
      },
    });
  },

  /**
   * Create a new user.
   */
  async create(data: {
    email: string;
    passwordHash: string;
    firstName?: string;
    lastName?: string;
    roleId: string;
    agreedToTerms: boolean;
    agreedToTermsAt?: Date;
  }): Promise<User> {
    return prisma.user.create({ data });
  },

  /**
   * List all users (no passwordHash returned — use select).
   */
  async findAll(params: { skip?: number; take?: number } = {}) {
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        ...params,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
          updatedAt: true,
          role: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.user.count(),
    ]);
    return { users, total };
  },

  /**
   * Update user's last login timestamp.
   */
  async updateLastLogin(id: string): Promise<void> {
    await prisma.user.update({
      where: { id },
      data: { lastLoginAt: new Date() },
    });
  },

  /**
   * Find role by name (used during registration)
   */
  async findRoleByName(name: string) {
    return prisma.role.findUnique({ where: { name } });
  },

  /**
   * Find user by id and include device count (for admin view).
   */
  async findByIdWithDeviceCount(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
        role: { select: { id: true, name: true } },
        _count: { select: { devices: true } },
      },
    });
  },

  /**
   * List all users with device count (admin only).
   */
  async findAllWithDeviceCount(params: { skip?: number; take?: number } = {}) {
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        ...params,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
          updatedAt: true,
          role: { select: { id: true, name: true } },
          _count: { select: { devices: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.user.count(),
    ]);
    return { users, total };
  },

  /**
   * Update a user's role.
   */
  async updateRole(userId: string, roleId: string) {
    return prisma.user.update({
      where: { id: userId },
      data: { roleId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        isActive: true,
        roleId: true,
        role: { select: { id: true, name: true } },
      },
    });
  },

  /**
   * Toggle user active status.
   */
  async setActive(userId: string, isActive: boolean) {
    return prisma.user.update({
      where: { id: userId },
      data: { isActive },
      select: {
        id: true,
        email: true,
        isActive: true,
        role: { select: { id: true, name: true } },
      },
    });
  },

  /**
   * List all roles with their permissions.
   */
  async findAllRoles() {
    return prisma.role.findMany({
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
      orderBy: { name: 'asc' },
    });
  },

  /**
   * Find role by ID (for validation before assigning).
   */
  async findRoleById(id: string) {
    return prisma.role.findUnique({ where: { id } });
  },

  /**
   * Delete a user by ID (admin only).
   * Cascades to devices and associated records cleanly in a transaction.
   */
  async deleteById(id: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const devices = await tx.device.findMany({
        where: { ownerId: id },
        select: { id: true },
      });
      const deviceIds = devices.map((d) => d.id);
      if (deviceIds.length > 0) {
        await tx.command.deleteMany({ where: { deviceId: { in: deviceIds } } });
        await tx.datastream.deleteMany({ where: { deviceId: { in: deviceIds } } });
        await tx.deviceCredential.deleteMany({ where: { deviceId: { in: deviceIds } } });
        await tx.device.deleteMany({ where: { ownerId: id } });
      }
      await tx.user.delete({ where: { id } });
    });
  },
};
