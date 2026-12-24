import { z } from 'zod';
import { AdjustmentReason, AuditActionType, InventoryUnit, WastageReason } from '@prisma/client';

// â”€â”€ Item â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const createInventoryItemSchema = z.object({
  name: z.string().min(1).max(100),
  unit: z.nativeEnum(InventoryUnit),
  requiresProcessing: z.boolean().default(true),
});

export type CreateInventoryItemInput = z.infer<typeof createInventoryItemSchema>;

export const updateInventoryItemSchema = createInventoryItemSchema
  .partial()
  .refine((item) => Object.keys(item).length > 0, 'At least one field is required');

export type UpdateInventoryItemInput = z.infer<typeof updateInventoryItemSchema>;

// Max single-item quantity for purchases and processing runs.
const MAX_ITEM_QUANTITY = 10_000;

const positiveQuantity = z
  .number()
  .positive()
  .max(MAX_ITEM_QUANTITY, `Quantity must be â‰¤ ${MAX_ITEM_QUANTITY}`)
  .refine((n) => /^\d+(\.\d{1,4})?$/.test(n.toString()), {
    message: 'Quantity must have at most 4 decimal places',
  });

// â”€â”€ Purchase (raw batch) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const purchaseInventorySchema = z.object({
  itemId: z.string().uuid(),
  quantity: positiveQuantity,
  purchasePricePerUnit: z.number().positive().optional(),
  supplierName: z.string().max(100).optional(),
  purchaseDate: z.string().datetime({ offset: true }).optional(),
  idempotencyKey: z.string().max(128).optional(),
});

export type PurchaseInventoryInput = z.infer<typeof purchaseInventorySchema>;

// â”€â”€ Process (raw batch â†’ usable inventory) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// inputQty  â€” how much raw is consumed from the batch
// usableQty â€” how much usable output was obtained (0 for pure spoilage runs)
// actionType â€” 'processing' (default) | 'spoilage'; controls WastageLog.reason

// Allows 0 for spoilage (usableQty = 0 â†’ full loss, no net inventory credit).
const nonNegativeQuantity = z
  .number()
  .min(0)
  .max(MAX_ITEM_QUANTITY, `Quantity must be â‰¤ ${MAX_ITEM_QUANTITY}`)
  .refine(
    (n) => n === 0 || /^\d+(\.\d{1,4})?$/.test(n.toString()),
    { message: 'Quantity must have at most 4 decimal places' },
  );

export const processInventorySchema = z.object({
  rawBatchId:  z.string().uuid(),
  inputQty:    positiveQuantity,
  usableQty:   nonNegativeQuantity,   // 0 = pure spoilage, no usable credit
  actionType:  z.enum(['processing', 'spoilage']).default('processing'),
  idempotencyKey: z.string().max(128).optional(),
}).superRefine((data, ctx) => {
  if (data.usableQty > data.inputQty) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['usableQty'],
      message: 'usableQty must be â‰¤ inputQty',
    });
  }
});

export type ProcessInventoryInput = z.infer<typeof processInventorySchema>;

// â”€â”€ Adjust (usable inventory manual correction) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const adjustInventorySchema = z.object({
  itemId: z.string().uuid(),
  adjustmentQuantity: z
    .number()
    .refine((n) => n !== 0, { message: 'adjustmentQuantity must be non-zero' })
    .refine((n) => /^-?\d+(\.\d{1,4})?$/.test(n.toString()), {
      message: 'adjustmentQuantity must have at most 4 decimal places',
    }),
  reason: z.nativeEnum(AdjustmentReason),
  idempotencyKey: z.string().max(128).optional(),
});

export type AdjustInventoryInput = z.infer<typeof adjustInventorySchema>;

// â”€â”€ Raw batch listing â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const listRawBatchesSchema = z.object({
  itemId: z.string().uuid().optional(),
  includeEmpty: z.coerce.boolean().default(false), // include batches with quantityRemaining = 0
});

export type ListRawBatchesQuery = z.infer<typeof listRawBatchesSchema>;

// â”€â”€ Wastage analytics â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const wastageAnalyticsSchema = z.object({
  groupBy: z.enum(['staff', 'supplier', 'time']),
  startDate: z.string().datetime({ offset: true }).optional(),
  endDate:   z.string().datetime({ offset: true }).optional(),
  itemId:    z.string().uuid().optional(),
});

export type WastageAnalyticsQuery = z.infer<typeof wastageAnalyticsSchema>;

// â”€â”€ Log listing â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const listLogsQuerySchema = z.object({
  type: z.enum(['processing', 'adjustments', 'all']).default('all'),
  itemId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type ListLogsQuery = z.infer<typeof listLogsQuerySchema>;

// â”€â”€ Re-export Prisma enums â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export { AdjustmentReason, AuditActionType, InventoryUnit, WastageReason };
