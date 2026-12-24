import { z } from 'zod';
import { UserRole } from '@prisma/client';

export const addUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(100),
  role: z.nativeEnum(UserRole),
  password: z.string().min(8).max(72).optional(),
});

export const updateUserRoleSchema = z.object({
  role: z.nativeEnum(UserRole),
});

export const updateUserPasswordSchema = z.object({
  password: z.string().min(8).max(72),
});

export type AddUserInput = z.infer<typeof addUserSchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
