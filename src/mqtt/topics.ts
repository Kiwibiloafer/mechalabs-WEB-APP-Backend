export const MQTT_PATTERNS = {
  TELEMETRY: 'mechalabs/v1/devices/+/telemetry',
  STATE: 'mechalabs/v1/devices/+/state',
  COMMAND_ACK: 'mechalabs/v1/devices/+/command/ack',
} as const;

export const buildTelemetryTopic = (deviceId: string): string =>
  `mechalabs/v1/devices/${deviceId}/telemetry`;

export const buildStateTopic = (deviceId: string): string =>
  `mechalabs/v1/devices/${deviceId}/state`;

export const buildCommandTopic = (deviceId: string): string =>
  `mechalabs/v1/devices/${deviceId}/command`;

export const buildCommandAckTopic = (deviceId: string): string =>
  `mechalabs/v1/devices/${deviceId}/command/ack`;

export interface ParsedTopic {
  deviceId: string;
  type: 'telemetry' | 'state' | 'command' | 'ack';
}

export const parseTopic = (topic: string): ParsedTopic | null => {
  const parts = topic.split('/');
  // Expected format: mechalabs / v1 / devices / {deviceId} / [telemetry | state | command | command/ack]
  if (parts.length < 5 || parts[0] !== 'mechalabs' || parts[1] !== 'v1' || parts[2] !== 'devices') {
    return null;
  }

  const deviceId = parts[3];
  const action = parts[4];

  if (action === 'telemetry') {
    return { deviceId, type: 'telemetry' };
  }
  if (action === 'state') {
    return { deviceId, type: 'state' };
  }
  if (action === 'command') {
    if (parts.length === 6 && parts[5] === 'ack') {
      return { deviceId, type: 'ack' };
    }
    return { deviceId, type: 'command' };
  }

  return null;
};
