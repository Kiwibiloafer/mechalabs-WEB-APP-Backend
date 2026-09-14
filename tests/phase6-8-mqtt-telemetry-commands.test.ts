import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { connectPrisma, disconnectPrisma, prisma } from '../src/config/database';
import { connectMqtt, disconnectMqtt } from '../src/mqtt/client';
import { closeInflux } from '../src/config/influxdb';
import { commandService } from '../src/services/command.service';
import { env } from '../src/config/env';
import mqtt, { MqttClient } from 'mqtt';
import { CommandStatus, DeviceStatus } from '@prisma/client';

describe('Phase 6, 7, 8 — MQTT, InfluxDB Telemetry & Command System', () => {
  let adminToken: string;
  let esp32Client: MqttClient;
  const testDeviceId = 'ESP32-DEMO-001';

  beforeAll(async () => {
    await connectPrisma();
    await connectMqtt();

    // Login admin
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@mechalabs.dev',
      password: 'admin123!@#',
    });
    adminToken = loginRes.body.data.accessToken;

    // Connect simulated ESP32 MQTT client
    await new Promise<void>((resolve, reject) => {
      esp32Client = mqtt.connect(`mqtt://${env.MQTT_HOST}:${env.MQTT_PORT}`, {
        clientId: `sim-esp32-${Date.now()}`,
        username: env.MQTT_USERNAME,
        password: env.MQTT_PASSWORD,
      });

      esp32Client.on('connect', () => {
        resolve();
      });

      esp32Client.on('error', (err) => {
        reject(err);
      });
    });
  });

  afterAll(async () => {
    if (esp32Client) {
      await new Promise<void>((res) => esp32Client.end(false, () => res()));
    }
    await disconnectMqtt();
    await closeInflux();
    await disconnectPrisma();
  });

  describe('Phase 6 — MQTT Client & State Handling', () => {
    it('updates device status when device publishes state message', async () => {
      const stateTopic = `mechalabs/v1/devices/${testDeviceId}/state`;
      esp32Client.publish(
        stateTopic,
        JSON.stringify({
          status: 'ONLINE',
          timestamp: new Date().toISOString(),
        }),
      );

      // Give backend time to process
      await new Promise((r) => setTimeout(r, 400));

      const device = await prisma.device.findUnique({
        where: { deviceId: testDeviceId },
      });

      expect(device?.status).toBe(DeviceStatus.ONLINE);
    });
  });

  describe('Phase 7 — Telemetry Ingestion & InfluxDB Historical Queries', () => {
    it('ingests MQTT telemetry into InfluxDB and updates lastSeenAt', async () => {
      const telemetryTopic = `mechalabs/v1/devices/${testDeviceId}/telemetry`;
      const testTemp = 29.8;
      const testRpm = 1600;

      esp32Client.publish(
        telemetryTopic,
        JSON.stringify({
          timestamp: new Date().toISOString(),
          data: {
            temperature: testTemp,
            motor_rpm: testRpm,
          },
        }),
      );

      // Allow write and flush to InfluxDB
      await new Promise((r) => setTimeout(r, 600));

      // 1. Check PostgreSQL lastSeenAt updated
      const device = await prisma.device.findUnique({
        where: { deviceId: testDeviceId },
      });
      expect(device?.lastSeenAt).toBeDefined();

      // 2. Check REST API historical query (Phase 7 Checkpoint)
      const res = await request(app)
        .get(`/api/v1/devices/${testDeviceId}/telemetry?datastream=temperature&limit=10`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.deviceId).toBe(testDeviceId);
      expect(res.body.data.points.length).toBeGreaterThan(0);

      const latestPoint = res.body.data.points[0];
      expect(latestPoint.datastream).toBe('temperature');
      expect(latestPoint.value).toBe(testTemp);
    });
  });

  describe('Phase 8 — Command System & End-to-End Control Checkpoint', () => {
    it('dispatches command via REST, publishes to MQTT, receives device ACK, and marks SUCCESS', async () => {
      const commandTopic = `mechalabs/v1/devices/${testDeviceId}/command`;
      const ackTopic = `mechalabs/v1/devices/${testDeviceId}/command/ack`;

      let receivedCommandId: string | null = null;
      let receivedValue: unknown = null;

      // Subscribe simulated ESP32 to command topic
      await new Promise<void>((resolve) => {
        esp32Client.subscribe(commandTopic, () => resolve());
      });

      // Handle command reception and send back ACK
      esp32Client.on('message', (topic, payload) => {
        if (topic === commandTopic) {
          const parsed = JSON.parse(payload.toString('utf8'));
          receivedCommandId = parsed.commandId;
          receivedValue = parsed.value;

          // Send ACK
          esp32Client.publish(
            ackTopic,
            JSON.stringify({
              commandId: parsed.commandId,
              status: 'SUCCESS',
              timestamp: new Date().toISOString(),
            }),
          );
        }
      });

      // 1. Trigger command via REST API
      const res = await request(app)
        .post(`/api/v1/devices/${testDeviceId}/commands`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          datastream: 'relay_1',
          value: true,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe(CommandStatus.SENT);
      const commandId = res.body.data.id;

      // 2. Wait for MQTT roundtrip and ACK processing
      await new Promise((r) => setTimeout(r, 600));

      expect(receivedCommandId).toBe(commandId);
      expect(receivedValue).toBe(true);

      // 3. Verify status updated to SUCCESS in REST API
      const checkRes = await request(app)
        .get(`/api/v1/devices/${testDeviceId}/commands/${commandId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(checkRes.status).toBe(200);
      expect(checkRes.body.success).toBe(true);
      expect(checkRes.body.data.status).toBe(CommandStatus.SUCCESS);
      expect(checkRes.body.data.ackedAt).toBeDefined();
    });

    it('marks timed-out commands as TIMEOUT', async () => {
      // Create a stale command
      const device = await prisma.device.findUnique({ where: { deviceId: testDeviceId } });
      const datastream = await prisma.datastream.findFirst({ where: { deviceId: device!.id } });

      const staleCommand = await prisma.command.create({
        data: {
          deviceId: device!.id,
          datastreamId: datastream!.id,
          value: 'false',
          status: CommandStatus.SENT,
          createdAt: new Date(Date.now() - 60000), // 60 seconds ago
        },
      });

      // Check timeout
      const count = await commandService.checkCommandTimeouts(30000);
      expect(count).toBeGreaterThanOrEqual(1);

      const refreshed = await prisma.command.findUnique({
        where: { id: staleCommand.id },
      });
      expect(refreshed?.status).toBe(CommandStatus.TIMEOUT);
    });
  });
});
