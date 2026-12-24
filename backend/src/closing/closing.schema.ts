import { z } from 'zod';

function getLocalDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// One entry per inventory item with its physically-counted actual quantity + optional note
const closingLineSchema = z.object({
  itemId: z.string().uuid(),
  actualQuantity: z.number().min(0),
  varianceNote: z.string().max(500).optional(),
});

// POST /inventory/closing — submit end-of-day physical count + cash reconciliation
export const createClosingSchema = z.object({
  closingDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'closingDate must be YYYY-MM-DD')
    .refine(
      (d) => d <= getLocalDateString(),
      'closingDate cannot be in the future',
    )
    .default(() => getLocalDateString()),
  items: z.array(closingLineSchema).min(1),
  // Cash reconciliation
  actualCash: z.number().min(0).optional(),
  actualOnlinePayments: z.number().min(0).optional(),
  cashVarianceNote: z.string().max(500).optional(),
});

// GET /inventory/variance query params
export const varianceQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  itemId: z.string().uuid().optional(),
  onlyWithVariance: z
    .string()
    .transform((v) => v === 'true')
    .optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

// GET /inventory/closing/sessions query params
export const sessionsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

// GET /inventory/closing/expected-revenue?date=YYYY-MM-DD
export const expectedRevenueQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD'),
});

export type CreateClosingInput = z.infer<typeof createClosingSchema>;
export type VarianceQuery = z.infer<typeof varianceQuerySchema>;
export type SessionsQuery = z.infer<typeof sessionsQuerySchema>;
export type ExpectedRevenueQuery = z.infer<typeof expectedRevenueQuerySchema>;
