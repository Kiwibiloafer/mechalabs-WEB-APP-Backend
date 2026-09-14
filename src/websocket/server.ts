import { Server as HTTPServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { verifyAccessToken } from '../utils/jwt';
import { logger } from '../config/logger';
import { getUserById } from '../services/auth.service';

// ─── Types ──────────────────────────────────────────────────────────────
interface AuthenticatedWebSocket extends WebSocket {
  userId?: string;
  deviceId?: string;
}

interface WSMessage {
  type: 'subscribe' | 'unsubscribe';
  deviceId?: string;
}

interface WSEvent {
  type: 'telemetry.updated' | 'device.status' | 'command.updated';
  deviceId: string;
  data: unknown;
}

// ─── WebSocket Server ─────────────────────────────────────────────────────
let wss: WebSocketServer | null = null;

export const setupWebSocket = (server: HTTPServer): void => {
  wss = new WebSocketServer({ 
    server,
    path: '/ws'
  });

  wss.on('connection', handleConnection);
  
  logger.info('WebSocket server initialized on /ws');
};

const handleConnection = (ws: AuthenticatedWebSocket, req: any): void => {
  // Extract token from query parameter
  const url = new URL(req.url, `http://${req.headers.host}`);
  const token = url.searchParams.get('token');

  if (!token) {
    ws.close(1008, 'Token required');
    return;
  }

  try {
    // Verify JWT token
    const payload = verifyAccessToken(token);
    ws.userId = payload.userId;

    logger.info({ userId: ws.userId }, 'WebSocket connection authenticated');

    ws.on('message', (data: string) => handleMessage(ws, data));
    ws.on('close', () => handleClose(ws));
    ws.on('error', (err) => logger.error({ err }, 'WebSocket error'));

  } catch (err) {
    logger.warn({ err }, 'WebSocket authentication failed');
    ws.close(1008, 'Invalid token');
  }
};

const handleMessage = (ws: AuthenticatedWebSocket, data: string): void => {
  try {
    const message: WSMessage = JSON.parse(data);

    if (message.type === 'subscribe' && message.deviceId) {
      ws.deviceId = message.deviceId;
      logger.info({ userId: ws.userId, deviceId: message.deviceId }, 'Client subscribed to device');
    } else if (message.type === 'unsubscribe') {
      ws.deviceId = undefined;
      logger.info({ userId: ws.userId }, 'Client unsubscribed');
    }
  } catch (err) {
    logger.error({ err }, 'Failed to parse WebSocket message');
  }
};

const handleClose = (ws: AuthenticatedWebSocket): void => {
  logger.info({ userId: ws.userId }, 'WebSocket connection closed');
};

// ─── Broadcasting ─────────────────────────────────────────────────────────
export const broadcastToDevice = (deviceId: string, event: WSEvent): void => {
  if (!wss) return;

  const message = JSON.stringify(event);
  let clientCount = 0;

  wss.clients.forEach((client) => {
    const ws = client as AuthenticatedWebSocket;
    
    // Only send to clients subscribed to this device
    if (ws.readyState === WebSocket.OPEN && ws.deviceId === deviceId) {
      ws.send(message);
      clientCount++;
    }
  });

  if (clientCount > 0) {
    logger.debug({ deviceId, event: event.type, clientCount }, 'Broadcasted WebSocket event');
  }
};

export const broadcastToUser = (userId: string, event: WSEvent): void => {
  if (!wss) return;

  const message = JSON.stringify(event);
  let clientCount = 0;

  wss.clients.forEach((client) => {
    const ws = client as AuthenticatedWebSocket;
    
    // Only send to the specific user
    if (ws.readyState === WebSocket.OPEN && ws.userId === userId) {
      ws.send(message);
      clientCount++;
    }
  });

  if (clientCount > 0) {
    logger.debug({ userId, event: event.type, clientCount }, 'Broadcasted WebSocket event to user');
  }
};

export const getWebSocketServer = (): WebSocketServer | null => wss;

export const closeWebSocket = (): void => {
  if (wss) {
    wss.close(() => {
      logger.info('WebSocket server closed');
    });
    wss = null;
  }
};