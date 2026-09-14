import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { connectPrisma, disconnectPrisma, prisma } from '../src/config/database';
import { requirePermission } from '../src/middleware/auth.middleware';
import { authenticate } from '../src/middleware/auth.middleware';

import authRouter from '../src/routes/auth.routes';

describe('Phase 4 — Auth & Permissions', () => {
  const testUser = {
    email: `test-${Date.now()}@mechalabs.dev`,
    password: 'Password123!@#',
    name: 'Phase Four Test User',
  };

  let userAccessToken: string;
  let userRefreshToken: string;
  let adminAccessToken: string;

  beforeAll(async () => {
    await connectPrisma();

    // Register a test route on authRouter specifically to test requirePermission checkpoint
    authRouter.get(
      '/test-permission',
      authenticate,
      requirePermission('USER_MANAGE'),
      (_req, res) => {
        res.status(200).json({ success: true, message: 'Granted' });
      },
    );
  });

  afterAll(async () => {
    // Cleanup created test user
    await prisma.user.deleteMany({
      where: { email: { startsWith: 'test-' } },
    });
    await disconnectPrisma();
  });

  describe('Registration', () => {
    it('rejects registration with invalid email or short password', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'invalid-email',
        password: '123',
      });
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('successfully registers a new user with default USER role', async () => {
      const res = await request(app).post('/api/v1/auth/register').send(testUser);
      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe(testUser.email.toLowerCase());
      expect(res.body.data.user.role).toBe('USER');
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();

      userAccessToken = res.body.data.accessToken;
      userRefreshToken = res.body.data.refreshToken;
    });

    it('rejects registration with duplicate email', async () => {
      const res = await request(app).post('/api/v1/auth/register').send(testUser);
      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
    });
  });

  describe('Login', () => {
    it('rejects login with wrong password', async () => {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: testUser.email,
        password: 'WrongPassword!',
      });
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('successfully logs in seeded admin and returns tokens', async () => {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'admin@mechalabs.dev',
        password: 'admin123!@#',
      });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.role).toBe('ADMIN');
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();

      adminAccessToken = res.body.data.accessToken;
    });
  });

  describe('Token Refresh', () => {
    it('refreshes token successfully with valid refresh token', async () => {
      const res = await request(app).post('/api/v1/auth/refresh').send({
        refreshToken: userRefreshToken,
      });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
    });

    it('rejects invalid refresh token', async () => {
      const res = await request(app).post('/api/v1/auth/refresh').send({
        refreshToken: 'invalid.token.signature',
      });
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Auth & Permission Checkpoints', () => {
    it('no token -> 401', async () => {
      const res = await request(app).get('/api/v1/auth/me');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('invalid token -> 401', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer invalid-token-string');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('INVALID_TOKEN');
    });

    it('valid user -> allowed (GET /auth/me)', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${userAccessToken}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.email).toBe(testUser.email.toLowerCase());
      expect(res.body.data.role).toBe('USER');
      expect(Array.isArray(res.body.data.permissions)).toBe(true);
    });

    it('no permission -> 403 (USER role lacks USER_MANAGE permission)', async () => {
      const res = await request(app)
        .get('/api/v1/auth/test-permission')
        .set('Authorization', `Bearer ${userAccessToken}`);
      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('has permission -> 200 (ADMIN role has USER_MANAGE permission)', async () => {
      const res = await request(app)
        .get('/api/v1/auth/test-permission')
        .set('Authorization', `Bearer ${adminAccessToken}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.body?.message || res.body.message).toBe('Granted');
    });
  });
});
