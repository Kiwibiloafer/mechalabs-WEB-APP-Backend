import { UserWithRole } from '../repositories/user.repository';

declare global {
  namespace Express {
    interface Request {
      user?: UserWithRole;
    }
  }
}

export {};
