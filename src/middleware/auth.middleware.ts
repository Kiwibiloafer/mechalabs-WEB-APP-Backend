import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/jwt';
import { userRepository, UserWithRole } from '../repositories/user.repository';
import { AppError } from '../errors/AppError';

declare global {
  namespace Express {
    interface Request {
      user?: UserWithRole;
    }
  }
}

export const authenticate = async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw AppError.unauthorized('Authentication token is required', 'UNAUTHORIZED');
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      throw AppError.unauthorized('Authentication token is required', 'UNAUTHORIZED');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw AppError.unauthorized('Invalid or expired token', 'INVALID_TOKEN');
    }

    const user = await userRepository.findById(payload.userId);
    if (!user || !user.isActive) {
      throw AppError.unauthorized('User not found or inactive', 'UNAUTHORIZED');
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

export const requireRole = (...roles: string[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(AppError.unauthorized('Authentication required', 'UNAUTHORIZED'));
    }

    if (!roles.includes(req.user.role.name)) {
      return next(AppError.forbidden('Forbidden: insufficient role', 'FORBIDDEN'));
    }

    next();
  };
};

export const requirePermission = (...permissions: string[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(AppError.unauthorized('Authentication required', 'UNAUTHORIZED'));
    }

    const userPermissions = new Set(req.user.role.permissions.map((p: { permission: { name: string } }) => p.permission.name));
    const hasAllPermissions = permissions.every((p) => userPermissions.has(p));

    if (!hasAllPermissions) {
      return next(AppError.forbidden('Forbidden: insufficient permissions', 'FORBIDDEN'));
    }

    next();
  };
};
