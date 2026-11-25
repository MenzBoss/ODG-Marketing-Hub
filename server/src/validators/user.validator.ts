import { z } from 'zod';
import { optionalPhoneSchema } from './phone.validator';

export const createUserSchema = z.object({
  name: z.string().min(2, 'Name is required').max(120),
  email: z.string().email('Valid email is required'),
  phone: optionalPhoneSchema,
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['admin', 'manager', 'officer', 'viewer']).default('officer'),
  isActive: z.boolean().default(true),
});

export const updateUserSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  phone: optionalPhoneSchema,
  role: z.enum(['admin', 'manager', 'officer', 'viewer']).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).optional(),
});

export const toggleUserStatusSchema = z.object({
  isActive: z.boolean(),
});
