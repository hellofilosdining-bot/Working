import { z } from 'zod';
import { OrderStatus, OrderType, PaymentStatus } from '@prisma/client';

// Maximum quantity for a single line item — prevents fat-finger entries.
const MAX_ITEM_QTY = 50;
// Maximum total item count across all lines in one order.
const MAX_ORDER_QTY = 200;

export const orderItemInputSchema = z.object({
  menuItemId: z.string().uuid(),
  quantity: z.number().int().positive().max(MAX_ITEM_QTY, `Quantity per item must be ≤ ${MAX_ITEM_QTY}`),
  notes: z.string().max(200).optional(),
});

export const createOrderSchema = z.object({
  tableNumber: z.string().max(20).optional(),
  notes: z.string().max(500).optional(),
  orderType: z.nativeEnum(OrderType).default('DINE_IN'),
  customerName: z.string().max(100).optional(),
  customerPhone: z.string().max(20).optional(),
  // Max 50 line items per order to prevent abuse and runaway transactions
  items: z.array(orderItemInputSchema).min(0).max(50),
  // When true: items whose menu items have no recipe are allowed through without
  // deduction (useful for non-inventory-tracked items like drinks/desserts).
  // When false (default): missing recipes cause the order to be rejected.
  allowMissingRecipes: z.boolean().default(false),
  // Optional client-supplied key — duplicate requests with the same key return
  // the original result instead of creating a second order.
  idempotencyKey: z.string().max(128).optional(),
}).superRefine((data, ctx) => {
  const ids = data.items.map((i) => i.menuItemId);
  const dupes = ids.filter((id, idx) => ids.indexOf(id) !== idx);
  if (dupes.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['items'],
      message: `Duplicate menuItemId(s) in order: ${[...new Set(dupes)].join(', ')}. Combine quantities into a single line item.`,
    });
  }

  const totalQty = data.items.reduce((sum, i) => sum + i.quantity, 0);
  if (totalQty > MAX_ORDER_QTY) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['items'],
      message: `Total order quantity (${totalQty}) exceeds maximum of ${MAX_ORDER_QTY}.`,
    });
  }
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(['confirmed', 'preparing', 'ready', 'cancelled']),
});

export const updatePaymentStatusSchema = z.object({
  paymentStatus: z.nativeEnum(PaymentStatus),
});

export const generateBillSchema = z.object({
  discountPercent: z.number().min(0).max(100).default(0),
});

export const addOrderItemsSchema = z.object({
  items: z.array(orderItemInputSchema).min(1).max(50),
  allowMissingRecipes: z.boolean().default(false),
}).superRefine((data, ctx) => {
  const ids = data.items.map((i) => i.menuItemId);
  const dupes = ids.filter((id, idx) => ids.indexOf(id) !== idx);
  if (dupes.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['items'],
      message: `Duplicate menuItemId(s): ${[...new Set(dupes)].join(', ')}. Combine quantities into one line.`,
    });
  }
  const totalQty = data.items.reduce((sum, i) => sum + i.quantity, 0);
  if (totalQty > MAX_ORDER_QTY) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['items'],
      message: `Total quantity (${totalQty}) exceeds maximum of ${MAX_ORDER_QTY}.`,
    });
  }
});

export const updateOrderItemSchema = z.object({
  quantity: z.number().int().positive().max(MAX_ITEM_QTY, `Quantity must be ≤ ${MAX_ITEM_QTY}`),
});

export type AddOrderItemsInput = z.infer<typeof addOrderItemsSchema>;
export type UpdateOrderItemInput = z.infer<typeof updateOrderItemSchema>;

export const listOrdersQuerySchema = z.object({
  status: z.nativeEnum(OrderStatus).optional(),
  paymentStatus: z.nativeEnum(PaymentStatus).optional(),
  orderType: z.nativeEnum(OrderType).optional(),
  tableNumber: z.string().max(20).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const updateBatchStatusSchema = z.object({
  status: z.enum(['confirmed', 'preparing', 'ready']),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
