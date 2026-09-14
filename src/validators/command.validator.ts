import { z } from 'zod';

export const createCommandSchema = z.object({
  body: z.object({
    datastream: z.string().min(1, 'Datastream key is required'),
    value: z.union([z.string(), z.number(), z.boolean()]),
  }),
});

export type CreateCommandInput = z.infer<typeof createCommandSchema>['body'];
