import { z } from 'zod';

export const dashboardSummaryQuerySchema = z.object({
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
}).refine(
  (range) => new Date(range.from) < new Date(range.to),
  { message: 'from must be earlier than to', path: ['to'] },
);
