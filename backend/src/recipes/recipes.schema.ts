import { z } from 'zod';

export const upsertRecipeLineSchema = z.object({
  inventoryItemId: z.string().uuid(),
  quantityRequiredPerUnit: z.number().positive(),
});

// POST /recipes — create or replace one ingredient line for a menu item
export const upsertRecipeSchema = z.object({
  menuItemId: z.string().uuid(),
  inventoryItemId: z.string().uuid(),
  quantityRequiredPerUnit: z.number().positive(),
});

// POST /recipes/bulk — replace the entire ingredient list for one menu item atomically
export const upsertRecipeBulkSchema = z.object({
  menuItemId: z.string().uuid(),
  ingredients: z
    .array(upsertRecipeLineSchema)
    .min(1)
    .superRefine((items, ctx) => {
      const ids = items.map((i) => i.inventoryItemId);
      const dupes = ids.filter((id, idx) => ids.indexOf(id) !== idx);
      if (dupes.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate inventoryItemId in ingredients: ${[...new Set(dupes)].join(', ')}`,
        });
      }
    }),
});

export const deleteRecipeLineSchema = z.object({
  menuItemId: z.string().uuid(),
  inventoryItemId: z.string().uuid(),
});

export type UpsertRecipeInput = z.infer<typeof upsertRecipeSchema>;
export type UpsertRecipeBulkInput = z.infer<typeof upsertRecipeBulkSchema>;
export type DeleteRecipeLineInput = z.infer<typeof deleteRecipeLineSchema>;
