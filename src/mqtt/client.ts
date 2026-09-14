import mqtt, { MqttClient, IClientOptions } from 'mqtt';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { MQTT_PATTERNS, parseTopic, buildCommandTopic } from './topics';
import { handleTelemetryMessage } from './handlers/telemetry.handler';
import { handleStateMessage } from './handlers/state.handler';
import { handleAckMessage } from './handlers/ack.handler';

let mqttClient: MqttClient | null = null;

export const connectMqtt = (): Promise<MqttClient> => {
  return new Promise((resolve, reject) => {
    if (mqttClient && mqttClient.connected) {
      return resolve(mqttClient);
    }

    const options: IClientOptions = {
      clientId: `backend-${process.pid}-${Math.random().toString(16).slice(2, 8)}`,
      username: env.MQTT_USERNAME,
      password: env.MQTT_PASSWORD,
      clean: true,
      reconnectPeriod: 2000,
      connectTimeout: 5000,
    };

    const brokerUrl = `mqtt://${env.MQTT_HOST}:${env.MQTT_PORT}`;
    logger.info({ brokerUrl, username: env.MQTT_USERNAME }, 'Connecting to MQTT broker...');

    const client = mqtt.connect(brokerUrl, options);

    client.on('connect', () => {
      logger.info('✅ Connected to MQTT broker');
      mqttClient = client;

      // Subscribe to backend incoming topics
      const topics = [
        MQTT_PATTERNS.TELEMETRY,
        MQTT_PATTERNS.STATE,
        MQTT_PATTERNS.COMMAND_ACK,
      ];

      client.subscribe(topics, (err, granted) => {
        if (err) {
          logger.error({ err }, 'Failed to subscribe to MQTT topics');
        } else if (granted) {
          logger.info({ granted: granted.map((g) => g.topic) }, 'Subscribed to MQTT topics');
        }
      });

      resolve(client);
    });

    client.on('message', async (topic: string, payload: Buffer) => {
      const parsed = parseTopic(topic);
      if (!parsed) return;

      const { deviceId, type } = parsed;

      switch (type) {
        case 'telemetry':
          await handleTelemetryMessage(deviceId, payload);
          break;
        case 'state':
          await handleStateMessage(deviceId, payload);
          break;
        case 'ack':
          await handleAckMessage(deviceId, payload);
          break;
        default:
          break;
      }
    });

    client.on('reconnect', () => {
      logger.warn('MQTT client reconnecting...');
    });

    client.on('error', (err) => {
      logger.error({ err }, 'MQTT client error');
      // Only reject on initial connect failure if not already connected
      if (!mqttClient) {
        reject(err);
      }
    });

    client.on('offline', () => {
      logger.warn('MQTT client offline');
    });
  });
};

export const publishCommand = async (
  deviceId: string,
  payload: Record<string, unknown>,
): Promise<void> => {
  if (!mqttClient || !mqttClient.connected) {
    throw new Error('MQTT client is not connected');
  }

  const topic = buildCommandTopic(deviceId);
  const message = JSON.stringify(payload);

  return new Promise((resolve, reject) => {
    mqttClient!.publish(topic, message, { qos: 1 }, (err) => {
      if (err) {
        logger.error({ err, topic }, 'Failed to publish command to MQTT');
        reject(err);
      } else {
        logger.debug({ topic, payload }, 'Command published to MQTT');
        resolve();
      }
    });
  });
};

export const getMqttClient = (): MqttClient | null => mqttClient;

export const disconnectMqtt = (): Promise<void> => {
  return new Promise((resolve) => {
    if (mqttClient) {
      mqttClient.end(false, () => {
        logger.info('MQTT client disconnected');
        mqttClient = null;
        resolve();
      });
    } else {
      resolve();
    }
  });
};
