import { Request, Response, NextFunction } from 'express';
import { deviceService } from '../services/device.service';

export const deviceController = {
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await deviceService.create(req.user!.id, req.body);
      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  },

  async findAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const skip = req.query.skip ? parseInt(req.query.skip as string, 10) : undefined;
      const take = req.query.take ? parseInt(req.query.take as string, 10) : undefined;
      const result = await deviceService.findAll(req.user!.id, req.user!.role.name, {
        skip,
        take,
      });
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  },

  async findById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const device = await deviceService.findByIdOrDeviceId(
        Array.isArray(req.params.id) ? req.params.id[0] : req.params.id,
        req.user!.id,
        req.user!.role.name,
      );
      res.status(200).json({
        success: true,
        data: device,
      });
    } catch (error) {
      next(error);
    }
  },

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const updated = await deviceService.update(
        Array.isArray(req.params.id) ? req.params.id[0] : req.params.id,
        req.user!.id,
        req.user!.role.name,
        req.body,
      );
      res.status(200).json({
        success: true,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  },

  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await deviceService.delete(
        Array.isArray(req.params.id) ? req.params.id[0] : req.params.id,
        req.user!.id,
        req.user!.role.name
      );
      res.status(200).json({
        success: true,
        message: 'Device deleted successfully',
      });
    } catch (error) {
      next(error);
    }
  },

  async regenerateSecret(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await deviceService.regenerateSecret(
        Array.isArray(req.params.id) ? req.params.id[0] : req.params.id,
        req.user!.id,
        req.user!.role.name,
        req.body.accountPassword,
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
