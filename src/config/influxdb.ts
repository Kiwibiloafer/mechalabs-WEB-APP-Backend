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
    .tag('datastream', input.datastream)
    .tag('source', 'mechalabs-backend');

  // InfluxDB enforces a single type per field name within a measurement.
  // We normalize all values to their canonical types:
  //   boolean → float (0.0 / 1.0)  — standard IoT convention for relay/switch
  //   number  → float
  //   string  → string
  if (typeof input.value === 'boolean') {
    point.floatField('value', input.value ? 1.0 : 0.0);
  } else if (typeof input.value === 'number') {
    point.floatField('value', input.value);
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
