import { z } from 'zod';
import { DataType, DatastreamCategory, DatastreamDirection } from '@prisma/client';

export const createDatastreamSchema = z.object({
  body: z.object({
    key: z
      .string()
      .min(1)
      .max(64)
      .regex(/^[a-zA-Z0-9_]+$/, 'key must be alphanumeric with underscores'),
    name: z.string().min(1, 'Name is required').max(100),
    dataType: z.nativeEnum(DataType),
    unit: z.string().max(32).nullable().optional(),
    category: z.nativeEnum(DatastreamCategory).default(DatastreamCategory.SENSOR),
    direction: z.nativeEnum(DatastreamDirection).default(DatastreamDirection.READ),
    minValue: z.number().nullable().optional(),
    maxValue: z.number().nullable().optional(),
  }),
});

export const updateDatastreamSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(100).optional(),
    unit: z.string().max(32).nullable().optional(),
    category: z.nativeEnum(DatastreamCategory).optional(),
    direction: z.nativeEnum(DatastreamDirection).optional(),
    minValue: z.number().nullable().optional(),
    maxValue: z.number().nullable().optional(),
    isActive: z.boolean().optional(),
  }),
});

export type CreateDatastreamInput = z.infer<typeof createDatastreamSchema>['body'];
export type UpdateDatastreamInput = z.infer<typeof updateDatastreamSchema>['body'];
