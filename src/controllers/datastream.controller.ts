import { Request, Response, NextFunction } from 'express';
import { datastreamService } from '../services/datastream.service';

export const datastreamController = {
  async findAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const datastreams = await datastreamService.findAllByDevice(
        Array.isArray(req.params.deviceId) ? req.params.deviceId[0] : req.params.deviceId,
        req.user!.id,
        req.user!.role.name,
      );
      res.status(200).json({
        success: true,
        data: datastreams,
      });
    } catch (error) {
      next(error);
    }
  },

  async findByKey(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const datastream = await datastreamService.findByKey(
        Array.isArray(req.params.deviceId) ? req.params.deviceId[0] : req.params.deviceId,
        Array.isArray(req.params.key) ? req.params.key[0] : req.params.key,
        req.user!.id,
        req.user!.role.name,
      );
      res.status(200).json({
        success: true,
        data: datastream,
      });
    } catch (error) {
      next(error);
    }
  },

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const datastream = await datastreamService.create(
        Array.isArray(req.params.deviceId) ? req.params.deviceId[0] : req.params.deviceId,
        req.user!.id,
        req.user!.role.name,
        req.body,
      );
      res.status(201).json({
        success: true,
        data: datastream,
      });
    } catch (error) {
      next(error);
    }
  },

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const datastream = await datastreamService.update(
        Array.isArray(req.params.deviceId) ? req.params.deviceId[0] : req.params.deviceId,
        Array.isArray(req.params.key) ? req.params.key[0] : req.params.key,
        req.user!.id,
        req.user!.role.name,
        req.body,
      );
      res.status(200).json({
        success: true,
        data: datastream,
      });
    } catch (error) {
      next(error);
    }
  },

  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await datastreamService.delete(
        Array.isArray(req.params.deviceId) ? req.params.deviceId[0] : req.params.deviceId,
        Array.isArray(req.params.key) ? req.params.key[0] : req.params.key,
        req.user!.id,
        req.user!.role.name,
      );
      res.status(200).json({
        success: true,
        message: 'Datastream deleted successfully',
      });
    } catch (error) {
      next(error);
    }
  },
};
