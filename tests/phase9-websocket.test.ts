import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { connectPrisma, disconnectPrisma } from '../src/config/database';
import { setupWebSocket, closeWebSocket } from '../src/websocket/server';
import { app } from '../src/app';
import { createTestServer } from './helpers/test-server';
import WebSocket from 'ws';

describe('Phase 9 — WebSocket Real-time Events', () => {
  let server: any;
  let serverPort: number;
  let testUser: { id: string; accessToken: string };
  let testDevice: { id: string; deviceId: string };

  beforeAll(async () => {
    await connectPrisma();
    server = createTestServer(app);
    serverPort = (server.address() as any).port;
    setupWebSocket(server);

    // Create test user
    const registerRes = await request(server)
      .post('/register')
      .send({ email: 'ws-test@example.com', password: 'Password123!' });
    
    testUser = registerRes.body.data;

    // Login to get token
    const loginRes = await request(server)
      .post('/login')
      .send({ email: 'ws-test@example.com', password: 'Password123!' });
    
    testUser.accessToken = loginRes.body.data.accessToken;

    // Create test device
    const deviceRes = await request(server)
      .post('/')
      .set('Authorization', `Bearer ${testUser.accessToken}`)
      .send({ deviceId: 'WS-TEST-DEVICE', name: 'WebSocket Test Device' });
    
    testDevice = deviceRes.body.data;
  });

  afterAll(async () => {
    closeWebSocket();
    server.close();
    await disconnectPrisma();
  });

  it('should reject WebSocket connection without token', async () => {
    const ws = new WebSocket(`ws://localhost:${serverPort}/ws`);
    
    await new Promise<void>((resolve) => {
      ws.on('close', (code) => {
        expect(code).toBe(1008); // Policy violation
        resolve();
      });
    });
  });

  it('should reject WebSocket connection with invalid token', async () => {
    const ws = new WebSocket(`ws://localhost:${serverPort}/ws?token=invalid-token`);
    
    await new Promise<void>((resolve) => {
      ws.on('close', (code) => {
        expect(code).toBe(1008); // Policy violation
        resolve();
      });
    });
  });

  it('should accept WebSocket connection with valid token', async () => {
    const ws = new WebSocket(`ws://localhost:${serverPort}/ws?token=${testUser.accessToken}`);
    
    await new Promise<void>((resolve) => {
      ws.on('open', () => {
        expect(ws.readyState).toBe(WebSocket.OPEN);
        ws.close();
        resolve();
      });
    });
  });

  it('should allow client to subscribe to device updates', async () => {
    const ws = new WebSocket(`ws://localhost:${serverPort}/ws?token=${testUser.accessToken}`);
    
    await new Promise<void>((resolve) => {
      ws.on('open', () => {
        ws.send(JSON.stringify({
          type: 'subscribe',
          deviceId: testDevice.deviceId
        }));
        
        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());
          expect(message).toHaveProperty('type');
          ws.close();
          resolve();
        });
      });
    });
  });

  it('should allow client to unsubscribe from device updates', async () => {
    const ws = new WebSocket(`ws://localhost:${serverPort}/ws?token=${testUser.accessToken}`);
    
    await new Promise<void>((resolve) => {
      ws.on('open', () => {
        ws.send(JSON.stringify({
          type: 'subscribe',
          deviceId: testDevice.deviceId
        }));
        
        setTimeout(() => {
          ws.send(JSON.stringify({
            type: 'unsubscribe'
          }));
          ws.close();
          resolve();
        }, 100);
      });
    });
  });

  it('should handle malformed WebSocket messages gracefully', async () => {
    const ws = new WebSocket(`ws://localhost:${serverPort}/ws?token=${testUser.accessToken}`);
    
    await new Promise<void>((resolve) => {
      ws.on('open', () => {
        ws.send('invalid-json');
        ws.close();
        resolve();
      });
    });
  });
});