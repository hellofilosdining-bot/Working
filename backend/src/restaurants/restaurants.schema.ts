import { z } from 'zod';

export const createRestaurantSchema = z.object({
  name: z.string().min(1).max(100),
  address: z.string().max(255).optional(),
  phone: z.string().max(20).optional(),
  email: z.string().email().optional(),
  currency: z.string().length(3).default('INR'),
});

export const updateRestaurantSchema = z.object({
  name: z.string().trim().min(1).max(100),
  address: z.string().trim().min(1).max(255),
  phone: z.string().trim().min(1).max(20),
  gstNumber: z.string().trim().max(15).nullable().optional()
    .transform((value) => value === undefined || value === null ? value : value.toUpperCase() || null)
    .refine((value) => value == null || /^[A-Z0-9]{15}$/.test(value), {
      message: 'GST number must contain 15 letters and numbers',
    }),
});

export const restaurantParamsSchema = z.object({
  restaurantId: z.string().uuid(),
});

export type CreateRestaurantInput = z.infer<typeof createRestaurantSchema>;
export type UpdateRestaurantInput = z.infer<typeof updateRestaurantSchema>;
