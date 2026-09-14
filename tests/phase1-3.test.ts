import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { connectPrisma, disconnectPrisma } from '../src/config/database';
import { userRepository } from '../src/repositories/user.repository';
import { deviceRepository } from '../src/repositories/device.repository';
import { datastreamRepository } from '../src/repositories/datastream.repository';
import { commandRepository } from '../src/repositories/command.repository';
import { DatastreamCategory, CommandStatus } from '@prisma/client';

describe('Phase 1 — Foundation & Health', () => {
  it('GET /api/v1/health returns 200 and ok status', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.timestamp).toBeDefined();
  });

  it('GET /api/v1/unknown returns 404 formatted error', async () => {
    const res = await request(app).get('/api/v1/unknown');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('Phase 2 & 3 — Database & Repositories CRUD', () => {
  beforeAll(async () => {
    await connectPrisma();
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it('User repository can query seeded admin', async () => {
    const admin = await userRepository.findByEmail('admin@mechalabs.dev');
    expect(admin).not.toBeNull();
    expect(admin?.role.name).toBe('ADMIN');
    expect(admin?.role.permissions.length).toBeGreaterThan(0);
  });

  it('Device repository can query seeded demo device', async () => {
    const device = await deviceRepository.findByDeviceId('ESP32-DEMO-001');
    expect(device).not.toBeNull();
    expect(device?.name).toBe('Demo ESP32');
  });

  it('Datastream repository supports fully custom datastreams', async () => {
    const device = await deviceRepository.findByDeviceId('ESP32-DEMO-001');
    expect(device).not.toBeNull();

    const datastreams = await datastreamRepository.findAllByDevice(device!.id);
    expect(datastreams.length).toBe(6);

    const customStream = datastreams.find((d) => d.key === 'custom_01');
    expect(customStream).toBeDefined();
    expect(customStream?.category).toBe(DatastreamCategory.CUSTOM);
    expect(customStream?.unit).toBe('index');
  });

  it('Command repository can create, read, and update status', async () => {
    const device = await deviceRepository.findByDeviceId('ESP32-DEMO-001');
    const datastreams = await datastreamRepository.findAllByDevice(device!.id);
    const ledStream = datastreams.find((d) => d.key === 'led_status')!;

    // Create command
    const cmd = await commandRepository.create({
      deviceId: device!.id,
      datastreamId: ledStream.id,
      value: 'true',
    });
    expect(cmd.id).toBeDefined();
    expect(cmd.status).toBe(CommandStatus.PENDING);

    // Update status to SENT
    const updated = await commandRepository.updateStatus(cmd.id, CommandStatus.SENT);
    expect(updated.status).toBe(CommandStatus.SENT);
    expect(updated.sentAt).not.toBeNull();

    // Query commands
    const list = await commandRepository.findAllByDevice(device!.id, { status: CommandStatus.SENT });
    expect(list.total).toBeGreaterThanOrEqual(1);
  });
});
