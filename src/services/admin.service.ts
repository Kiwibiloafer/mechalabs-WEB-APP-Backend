import { userRepository } from '../repositories/user.repository';
import { deviceRepository } from '../repositories/device.repository';
import { AppError } from '../errors/AppError';
import { hashPassword } from '../utils/password';
import { prisma } from '../config/database';

export const adminService = {
  /**
   * List all users with device count (paginated).
   */
  async listUsers(params: { skip?: number; take?: number } = {}) {
    return userRepository.findAllWithDeviceCount(params);
  },

  /**
   * Get a single user by ID with device count.
   */
  async getUserById(id: string) {
    const user = await userRepository.findByIdWithDeviceCount(id);
    if (!user) {
      throw AppError.notFound('User not found', 'USER_NOT_FOUND');
    }
    return user;
  },

  /**
   * Update a user's role.
   */
  async updateUserRole(userId: string, roleId: string) {
    const role = await userRepository.findRoleById(roleId);
    if (!role) {
      throw AppError.notFound('Role not found', 'ROLE_NOT_FOUND');
    }
    return userRepository.updateRole(userId, roleId);
  },

  /**
   * Toggle a user's active status.
   * Admins cannot deactivate themselves.
   */
  async toggleUserActive(userId: string, requesterId: string) {
    if (userId === requesterId) {
      throw AppError.forbidden('Admins cannot deactivate their own account', 'FORBIDDEN');
    }
    const user = await userRepository.findByIdWithDeviceCount(userId);
    if (!user) {
      throw AppError.notFound('User not found', 'USER_NOT_FOUND');
    }
    return userRepository.setActive(userId, !user.isActive);
  },

  /**
   * List all roles with permissions and user counts.
   */
  async listRoles() {
    return userRepository.findAllRoles();
  },

  /**
   * Platform-wide statistics.
   */
  async getStats() {
    const [totalUsers, activeUsers, totalDevices, onlineDevices] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isActive: true } }),
      prisma.device.count(),
      prisma.device.count({ where: { status: 'ONLINE' } }),
    ]);

    return {
      users: {
        total: totalUsers,
        active: activeUsers,
        inactive: totalUsers - activeUsers,
      },
      devices: {
        total: totalDevices,
        online: onlineDevices,
        offline: totalDevices - onlineDevices,
      },
    };
  },

  /**
   * List ALL devices across all users (admin view) with owner info.
   */
  async listAllDevices(params: { skip?: number; take?: number } = {}) {
    return deviceRepository.findAllWithOwner(params);
  },

  /**
   * Get all devices belonging to a specific user (for admin user-device view).
   */
  async getUserDevices(userId: string) {
    const user = await userRepository.findByIdWithDeviceCount(userId);
    if (!user) {
      throw AppError.notFound('User not found', 'USER_NOT_FOUND');
    }
    return deviceRepository.findAllByOwner(userId, { take: 200 });
  },

  /**
   * Create a new user (admin-initiated).
   * Admin can specify any role.
   */
  async createUser(input: {
    email: string;
    password: string;
    firstName?: string;
    lastName?: string;
    roleId: string;
  }) {
    const existing = await userRepository.findByEmail(input.email.toLowerCase());
    if (existing) {
      throw AppError.conflict('Email is already registered', 'EMAIL_ALREADY_EXISTS');
    }

    const role = await userRepository.findRoleById(input.roleId);
    if (!role) {
      throw AppError.notFound('Role not found', 'ROLE_NOT_FOUND');
    }

    const passwordHash = await hashPassword(input.password);
    const user = await userRepository.create({
      email: input.email.toLowerCase(),
      passwordHash,
      firstName: input.firstName,
      lastName: input.lastName,
      roleId: input.roleId,
      // Admin-created users are treated as having accepted terms on behalf of the org
      agreedToTerms: true,
      agreedToTermsAt: new Date(),
    });

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: { id: role.id, name: role.name },
      isActive: user.isActive,
      createdAt: user.createdAt,
    };
  },

  /**
   * Delete a user (admin only).
   * Admin cannot delete themselves.
   */
  async deleteUser(userId: string, requesterId: string) {
    if (userId === requesterId) {
      throw AppError.forbidden('Admins cannot delete their own account', 'FORBIDDEN');
    }
    const user = await userRepository.findByIdWithDeviceCount(userId);
    if (!user) {
      throw AppError.notFound('User not found', 'USER_NOT_FOUND');
    }
    await userRepository.deleteById(userId);
  },
};
