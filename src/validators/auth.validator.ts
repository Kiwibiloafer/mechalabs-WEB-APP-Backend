import { z } from 'zod';

export const registerSchema = z.object({
  body: z.object({
    email: z.string().email('Invalid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters long'),
    name: z.string().min(2, 'Name must be at least 2 characters long').max(100).optional(),
    firstName: z.string().min(1).max(100).optional(),
    lastName: z.string().max(100).optional(),
    agreedToTerms: z
      .boolean({
        required_error: 'You must accept the Terms of Service',
        invalid_type_error: 'agreedToTerms must be a boolean',
      })
      .refine((val) => val === true, {
        message: 'You must accept the Terms of Service to create an account',
      }),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email('Invalid email address'),
    password: z.string().min(1, 'Password is required'),
  }),
});

export const refreshTokenSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1, 'Refresh token is required'),
  }),
});

export type RegisterInput = z.infer<typeof registerSchema>['body'];
export type LoginInput = z.infer<typeof loginSchema>['body'];
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>['body'];
