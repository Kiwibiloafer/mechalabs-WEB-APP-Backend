import { getQueryApi } from '../config/influxdb';
import { env } from '../config/env';
import { deviceService } from './device.service';
import { datastreamRepository } from '../repositories/datastream.repository';
import { prisma } from '../config/database';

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

    const rangeStart = params.from || (params.limit === 1 ? '-30d' : '-24h');
    const rangeStop = params.to || 'now()';
    const limit = Math.min(Math.max(params.limit || 100, 1), 1000);

    let fluxFilter = `r._measurement == "telemetry" and r.deviceId == "${device.deviceId}"`;

    if (params.datastream) {
      // Single datastream filter — most efficient, passed through from frontend single-select
      fluxFilter += ` and r.datastream == "${params.datastream}"`;
    } else {
      // No specific datastream requested — filter to only configured READ datastreams
      // This prevents unconfigured raw keys from leaking through
      const configuredDatastreams = await datastreamRepository.findAllByDevice(device.id);
      const readDatastreams = configuredDatastreams.filter((ds) => ds.direction !== 'WRITE');

      if (readDatastreams.length > 0) {
        // Build an OR filter over the configured READ keys
        const keyFilters = readDatastreams
          .map((ds) => `r.datastream == "${ds.key}"`)
          .join(' or ');
        fluxFilter += ` and (${keyFilters})`;
      }
      // If no READ datastreams configured, return everything (graceful fallback for new devices)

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
        async complete() {
          if (points.length === 0 && params.datastream) {
            try {
              const lastCmd = await prisma.command.findFirst({
                where: {
                  deviceId: device.id,
                  datastream: { key: params.datastream },
                  status: { in: ['SUCCESS', 'SENT'] },
                },
                orderBy: { createdAt: 'desc' },
              });

              if (lastCmd) {
                let val: any = lastCmd.value;
                if (val === 'true') val = true;
                else if (val === 'false') val = false;
                else if (!isNaN(Number(val)) && val.trim() !== '') val = Number(val);

                return resolve({
                  deviceId: device.deviceId,
                  count: 1,
                  points: [
                    {
                      time: (lastCmd.ackedAt || lastCmd.sentAt || lastCmd.createdAt).toISOString(),
                      datastream: params.datastream,
                      value: val,
                    },
                  ],
                });
              }
            } catch {
              // Ignore fallback error and return empty
            }
          }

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
