import { Point } from '@influxdata/influxdb-client';
import { getInfluxWriteApi, getInfluxQueryApi, closeInflux } from './database';
import { logger } from './logger';

export interface TelemetryPointInput {
  deviceId: string;
  datastream: string;
  value: number | boolean | string;
  timestamp?: Date;
}

export const writeTelemetryPoint = (input: TelemetryPointInput): void => {
  const writer = getInfluxWriteApi();
  const point = new Point('telemetry')
    .tag('deviceId', input.deviceId)
    .tag('datastream', input.datastream);

  if (typeof input.value === 'number') {
    point.floatField('value', input.value);
  } else if (typeof input.value === 'boolean') {
    point.booleanField('value', input.value);
  } else {
    point.stringField('value', String(input.value));
  }

  if (input.timestamp) {
    point.timestamp(input.timestamp);
  } else {
    point.timestamp(new Date());
  }

  writer.writePoint(point);
};

export const flushTelemetry = async (): Promise<void> => {
  try {
    const writer = getInfluxWriteApi();
    await writer.flush();
  } catch (err) {
    logger.error({ err }, 'Error flushing InfluxDB write buffer');
  }
};

export {
  getInfluxWriteApi,
  getInfluxQueryApi,
  closeInflux,
  getInfluxWriteApi as getWriteApi,
  getInfluxQueryApi as getQueryApi,
};
