import { z } from 'zod';

export const createDeviceSchema = z.object({
  body: z.object({
    deviceId: z
      .string()
      .min(3)
      .max(64)
      .regex(/^[a-zA-Z0-9_-]+$/, 'deviceId must be alphanumeric with hyphens or underscores')
      .optional(),
    name: z.string().min(2, 'Name must be at least 2 characters').max(100),
    description: z.string().max(255).optional(),
    firmwareVersion: z.string().max(50).optional(),
  }),
});

export const updateDeviceSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(100).optional(),
    description: z.string().max(255).optional(),
    firmwareVersion: z.string().max(50).optional(),
  }),
});

export const regenerateSecretSchema = z.object({
  body: z.object({
    accountPassword: z.string().min(1, 'Account password is required'),
  }),
});

export type CreateDeviceInput = z.infer<typeof createDeviceSchema>['body'];
export type UpdateDeviceInput = z.infer<typeof updateDeviceSchema>['body'];
export type RegenerateSecretInput = z.infer<typeof regenerateSecretSchema>['body'];
