import { z } from 'zod';

export const PHONE_REGEX = /^\d{10}$/;
export const PHONE_ERROR_MESSAGE = 'Phone number must be exactly 10 digits';

export const requiredPhoneSchema = z
  .string()
  .trim()
  .regex(PHONE_REGEX, PHONE_ERROR_MESSAGE);

export const optionalPhoneSchema = z
  .string()
  .trim()
  .refine((val) => val === '' || PHONE_REGEX.test(val), PHONE_ERROR_MESSAGE)
  .optional();
