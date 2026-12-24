import { z } from 'zod';

export const createMenuItemSchema = z.object({
  name:        z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  price:       z.number().positive().multipleOf(0.01),
  category:    z.string().max(50).optional(),
  tag:         z.enum(['veg', 'nonveg', 'vegan']).default('veg'),
  isAvailable: z.boolean().default(true),
  sortOrder:   z.number().int().min(0).default(0),
});

export const updateMenuItemSchema = createMenuItemSchema.partial();

export const createMenuCategorySchema = z.object({
  name: z.string().trim().min(1).max(50),
});

export const menuCategoryParamsSchema = z.object({
  categoryId: z.string().uuid(),
});

export type CreateMenuItemInput = z.infer<typeof createMenuItemSchema>;
export type UpdateMenuItemInput = z.infer<typeof updateMenuItemSchema>;
export type CreateMenuCategoryInput = z.infer<typeof createMenuCategorySchema>;
