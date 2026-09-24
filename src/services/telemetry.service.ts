import { getQueryApi } from '../config/influxdb';
import { env } from '../config/env';
import { deviceService } from './device.service';

export interface TelemetryQueryParams {
  datastream?: string;
  from?: string; // e.g. "-1h", "-7d", or ISO string
  to?: string;   // e.g. "now()" or ISO string
  limit?: number;
}

export interface TelemetryPoint {
  time: string;       // ISO timestamp — matches frontend TelemetryPoint type
  datastream: string;
  value: number | boolean | string;
}

export const telemetryService = {
  async queryTelemetry(
    idOrDeviceId: string,
    userId: string,
    role: string,
    params: TelemetryQueryParams,
  ): Promise<{ deviceId: string; count: number; points: TelemetryPoint[] }> {
    const device = await deviceService.findByIdOrDeviceId(idOrDeviceId, userId, role);

    const queryApi = getQueryApi();

    const rangeStart = params.from || '-24h';
    const rangeStop = params.to || 'now()';
    const limit = Math.min(Math.max(params.limit || 100, 1), 1000);

    let fluxFilter = `r._measurement == "telemetry" and r.deviceId == "${device.deviceId}"`;
    if (params.datastream) {
      fluxFilter += ` and r.datastream == "${params.datastream}"`;
    }

    const fluxQuery = `
      from(bucket: "${env.INFLUXDB_BUCKET}")
        |> range(start: ${rangeStart.startsWith('-') || rangeStart === 'now()' ? rangeStart : `time(v: "${rangeStart}")`}, stop: ${rangeStop === 'now()' ? 'now()' : `time(v: "${rangeStop}")`})
        |> filter(fn: (r) => ${fluxFilter})
        |> sort(columns: ["_time"], desc: true)
        |> limit(n: ${limit})
    `;

    const points: TelemetryPoint[] = [];

    return new Promise((resolve, reject) => {
      queryApi.queryRows(fluxQuery, {
        next(row, tableMetadata) {
          const o = tableMetadata.toObject(row);
          points.push({
            time: o._time,       // 'time' matches TelemetryPoint type used by frontend
            datastream: o.datastream,
            value: o._value,
          });
        },
        error(error) {
          reject(error);
        },
        complete() {
          resolve({
            deviceId: device.deviceId,
            count: points.length,
            points,
          });
        },
      });
    });
  },
};
