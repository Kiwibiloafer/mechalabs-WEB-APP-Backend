import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { connectPrisma, disconnectPrisma, prisma } from '../src/config/database';
import { DataType, DatastreamCategory, DatastreamDirection } from '@prisma/client';

describe('Phase 5 — Device & Datastream API', () => {
  let userAToken: string;
  let userBToken: string;
  let adminToken: string;

  let createdDeviceId: string; // human-readable deviceId

  beforeAll(async () => {
    await connectPrisma();

    // Register User A
    const resA = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: `usera-${Date.now()}@mechalabs.dev`,
        password: 'Password123!@#',
        name: 'User A',
      });
    userAToken = resA.body.data.accessToken;

    // Register User B
    const resB = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: `userb-${Date.now()}@mechalabs.dev`,
        password: 'Password123!@#',
        name: 'User B',
      });
    userBToken = resB.body.data.accessToken;

    // Login Admin
    const resAdmin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@mechalabs.dev',
        password: 'admin123!@#',
      });
    adminToken = resAdmin.body.data.accessToken;
  });

  afterAll(async () => {
    // Cleanup created devices and test users
    await prisma.device.deleteMany({
      where: { deviceId: { startsWith: 'TEST-DEV-' } },
    });
    await prisma.user.deleteMany({
      where: {
        email: { contains: '@mechalabs.dev' },
        NOT: { email: 'admin@mechalabs.dev' },
      },
    });
    await disconnectPrisma();
  });

  describe('Device CRUD & Credentials', () => {
    it('creates a new device and generates device credentials', async () => {
      const res = await request(app)
        .post('/api/v1/devices')
        .set('Authorization', `Bearer ${userAToken}`)
        .send({
          deviceId: `TEST-DEV-${Date.now()}`,
          name: 'ESP32 Factory Node',
          description: 'Factory node for environmental monitoring',
          firmwareVersion: '1.0.0',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.device).toBeDefined();
      expect(res.body.data.credentials).toBeDefined();
      expect(res.body.data.credentials.deviceId).toBeDefined();
      expect(res.body.data.credentials.deviceSecret).toBeDefined();

      createdDeviceId = res.body.data.device.deviceId;
    });

    it('lists devices belonging to User A', async () => {
      const res = await request(app)
        .get('/api/v1/devices')
        .set('Authorization', `Bearer ${userAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.total).toBeGreaterThanOrEqual(1);
      expect(res.body.data.devices.some((d: { deviceId: string }) => d.deviceId === createdDeviceId)).toBe(true);
    });

    it('rejects creation with duplicate deviceId', async () => {
      const res = await request(app)
        .post('/api/v1/devices')
        .set('Authorization', `Bearer ${userAToken}`)
        .send({
          deviceId: createdDeviceId,
          name: 'Duplicate Device',
        });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('DEVICE_ALREADY_EXISTS');
    });

    it('updates device metadata by owner', async () => {
      const res = await request(app)
        .patch(`/api/v1/devices/${createdDeviceId}`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({
          name: 'ESP32 Factory Node Updated',
          firmwareVersion: '1.0.1',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('ESP32 Factory Node Updated');
      expect(res.body.data.firmwareVersion).toBe('1.0.1');
    });
  });

  describe('Device Ownership Verification', () => {
    it('prevents User B from reading User A device (403)', async () => {
      const res = await request(app)
        .get(`/api/v1/devices/${createdDeviceId}`)
        .set('Authorization', `Bearer ${userBToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('prevents User B from updating User A device (403)', async () => {
      const res = await request(app)
        .patch(`/api/v1/devices/${createdDeviceId}`)
        .set('Authorization', `Bearer ${userBToken}`)
        .send({ name: 'Hacked Device Name' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('allows Admin to view User A device (200)', async () => {
      const res = await request(app)
        .get(`/api/v1/devices/${createdDeviceId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.deviceId).toBe(createdDeviceId);
    });
  });

  describe('Datastream CRUD & Arbitrary Datastreams Checkpoint', () => {
    it('creates temperature datastream', async () => {
      const res = await request(app)
        .post(`/api/v1/devices/${createdDeviceId}/datastreams`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({
          key: 'temperature',
          name: 'Ambient Temperature',
          dataType: DataType.DOUBLE,
          unit: '°C',
          category: DatastreamCategory.SENSOR,
          direction: DatastreamDirection.READ,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.key).toBe('temperature');
      expect(res.body.data.unit).toBe('°C');
    });

    it('creates motor_rpm datastream', async () => {
      const res = await request(app)
        .post(`/api/v1/devices/${createdDeviceId}/datastreams`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({
          key: 'motor_rpm',
          name: 'Motor RPM',
          dataType: DataType.DOUBLE,
          unit: 'RPM',
          category: DatastreamCategory.SENSOR,
          direction: DatastreamDirection.READ,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.key).toBe('motor_rpm');
      expect(res.body.data.unit).toBe('RPM');
    });

    it('creates custom_01 datastream without code changes', async () => {
      const res = await request(app)
        .post(`/api/v1/devices/${createdDeviceId}/datastreams`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({
          key: 'custom_01',
          name: 'Custom Metric 01',
          dataType: DataType.DOUBLE,
          unit: 'index',
          category: DatastreamCategory.CUSTOM,
          direction: DatastreamDirection.READ,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.key).toBe('custom_01');
      expect(res.body.data.category).toBe(DatastreamCategory.CUSTOM);
    });

    it('rejects duplicate datastream key on same device', async () => {
      const res = await request(app)
        .post(`/api/v1/devices/${createdDeviceId}/datastreams`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({
          key: 'temperature',
          name: 'Duplicate Temperature',
          dataType: DataType.DOUBLE,
        });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('DATASTREAM_ALREADY_EXISTS');
    });

    it('lists all datastreams for device', async () => {
      const res = await request(app)
        .get(`/api/v1/devices/${createdDeviceId}/datastreams`)
        .set('Authorization', `Bearer ${userAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBe(3);
      const keys = res.body.data.map((d: { key: string }) => d.key);
      expect(keys).toContain('temperature');
      expect(keys).toContain('motor_rpm');
      expect(keys).toContain('custom_01');
    });

    it('updates a datastream', async () => {
      const res = await request(app)
        .patch(`/api/v1/devices/${createdDeviceId}/datastreams/temperature`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({
          name: 'Calibrated Temperature',
          unit: 'degC',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Calibrated Temperature');
      expect(res.body.data.unit).toBe('degC');
    });

    it('deletes a datastream', async () => {
      const res = await request(app)
        .delete(`/api/v1/devices/${createdDeviceId}/datastreams/custom_01`)
        .set('Authorization', `Bearer ${userAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const listRes = await request(app)
        .get(`/api/v1/devices/${createdDeviceId}/datastreams`)
        .set('Authorization', `Bearer ${userAToken}`);
      expect(listRes.body.data.length).toBe(2);
    });
  });
});
