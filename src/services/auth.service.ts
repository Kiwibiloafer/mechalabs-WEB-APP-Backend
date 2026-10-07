import { userRepository } from '../repositories/user.repository';
import { RegisterInput, LoginInput } from '../validators/auth.validator';
import { hashPassword, verifyPassword } from '../utils/password';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { AppError } from '../errors/AppError';

export const authService = {
  async register(input: RegisterInput) {
    const existingUser = await userRepository.findByEmail(input.email);
    if (existingUser) {
      throw AppError.conflict('Email is already registered', 'EMAIL_ALREADY_EXISTS');
    }

    const defaultRole = await userRepository.findRoleByName('USER');
    if (!defaultRole) {
      throw AppError.internal('Default user role is missing from database');
    }

    let firstName = input.firstName;
    let lastName = input.lastName;
    if (!firstName && input.name) {
      const parts = input.name.trim().split(' ');
      firstName = parts[0];
      lastName = parts.slice(1).join(' ') || undefined;
    }

    const passwordHash = await hashPassword(input.password);

    const user = await userRepository.create({
      email: input.email.toLowerCase(),
      passwordHash,
      firstName,
      lastName,
      roleId: defaultRole.id,
      agreedToTerms: input.agreedToTerms,
      agreedToTermsAt: input.agreedToTerms ? new Date() : undefined,
    });

    const accessToken = signAccessToken({
      userId: user.id,
      email: user.email,
      role: defaultRole.name,
    });
    const refreshToken = signRefreshToken({ userId: user.id });

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: defaultRole.name,
      },
      accessToken,
      refreshToken,
    };
  },

  async login(input: LoginInput) {
    const user = await userRepository.findByEmail(input.email.toLowerCase());
    if (!user) {
      throw AppError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      throw AppError.forbidden('Account has been deactivated', 'ACCOUNT_DEACTIVATED');
    }

    const isMatch = await verifyPassword(user.passwordHash, input.password);
    if (!isMatch) {
      throw AppError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    await userRepository.updateLastLogin(user.id);

    const accessToken = signAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role.name,
    });
    const refreshToken = signRefreshToken({ userId: user.id });

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role.name,
      },
      accessToken,
      refreshToken,
    };
  },

  async refresh(refreshToken: string) {
    let payload: { userId: string };
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      throw AppError.unauthorized('Invalid or expired refresh token', 'INVALID_TOKEN');
    }

    const user = await userRepository.findById(payload.userId);
    if (!user || !user.isActive) {
      throw AppError.unauthorized('User not found or inactive', 'UNAUTHORIZED');
    }

    const accessToken = signAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role.name,
    });
    const newRefreshToken = signRefreshToken({ userId: user.id });

    return {
      accessToken,
      refreshToken: newRefreshToken,
    };
  },
};
