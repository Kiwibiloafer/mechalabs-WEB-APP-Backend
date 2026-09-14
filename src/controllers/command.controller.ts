import { Request, Response, NextFunction } from 'express';
import { commandService } from '../services/command.service';
import { CommandStatus } from '@prisma/client';

export const commandController = {
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const command = await commandService.sendCommand(
        Array.isArray(req.params.deviceId) ? req.params.deviceId[0] : req.params.deviceId,
        req.user!.id,
        req.user!.role.name,
        req.body,
      );
      res.status(201).json({
        success: true,
        data: command,
      });
    } catch (error) {
      next(error);
    }
  },

  async findAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const skip = req.query.skip ? parseInt(req.query.skip as string, 10) : undefined;
      const take = req.query.take ? parseInt(req.query.take as string, 10) : undefined;
      const status = req.query.status as CommandStatus | undefined;

      const result = await commandService.getCommands(
        Array.isArray(req.params.deviceId) ? req.params.deviceId[0] : req.params.deviceId,
        req.user!.id,
        req.user!.role.name,
        {
          skip,
          take,
          status,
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

  async findById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const command = await commandService.getCommandById(
        Array.isArray(req.params.deviceId) ? req.params.deviceId[0] : req.params.deviceId,
        Array.isArray(req.params.commandId) ? req.params.commandId[0] : req.params.commandId,
        req.user!.id,
        req.user!.role.name,
      );

      res.status(200).json({
        success: true,
        data: command,
      });
    } catch (error) {
      next(error);
    }
  },
};
