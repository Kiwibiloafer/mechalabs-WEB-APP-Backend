import { Request, Response, NextFunction } from 'express';
import { telemetryService } from '../services/telemetry.service';

export const telemetryController = {
  async getTelemetry(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : undefined;
      const datastream = req.query.datastream as string | undefined;
      const from = req.query.from as string | undefined;
      const to = req.query.to as string | undefined;

      const result = await telemetryService.queryTelemetry(
        Array.isArray(req.params.deviceId) ? req.params.deviceId[0] : req.params.deviceId,
        req.user!.id,
        req.user!.role.name,
        {
          datastream,
          from,
          to,
          limit,
        },
      );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  },
};
