import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('auth.validation.emailInvalid'),
  password: z.string().min(1, 'auth.validation.passwordRequired').max(128),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'auth.validation.fullNameMin')
    .max(120, 'auth.validation.fullNameMax'),
  email: z.string().trim().email('auth.validation.emailInvalid'),
  password: z
    .string()
    .min(8, 'auth.validation.passwordMin')
    .max(128, 'auth.validation.passwordMax'),
  timezone: z.string().trim().min(2).max(64).default('Asia/Ho_Chi_Minh'),
  locale: z.enum(['vi', 'en']).default('vi'),
});

export type RegisterFormValues = z.infer<typeof registerSchema>;
