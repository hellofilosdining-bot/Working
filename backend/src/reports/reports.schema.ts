import { z } from 'zod';

export const generateReportBodySchema = z.object({
  from:      z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'from must be YYYY-MM-DD'),
  to:        z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'to must be YYYY-MM-DD'),
  aiEnabled: z.boolean().default(true),
}).refine(
  (d) => new Date(d.from) <= new Date(d.to),
  { message: 'from must be ≤ to', path: ['from'] },
).refine(
  (d) => {
    const diffMs  = new Date(d.to).getTime() - new Date(d.from).getTime();
    const diffDays = diffMs / (1000 * 60 * 60 * 24);
    return diffDays <= 366;
  },
  { message: 'Date range cannot exceed 366 days', path: ['to'] },
);

export type GenerateReportBody = z.infer<typeof generateReportBodySchema>;
