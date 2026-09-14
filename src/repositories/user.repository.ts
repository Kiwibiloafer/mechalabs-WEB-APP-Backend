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
   * Find role by name (used during registration).
   */
  async findRoleByName(name: string) {
    return prisma.role.findUnique({ where: { name } });
  },
};
