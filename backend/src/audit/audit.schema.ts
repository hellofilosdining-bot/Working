import { z } from 'zod';
import { AuditActionType, LedgerDirection, LedgerType } from '@prisma/client';

export const listAuditLogsQuerySchema = z.object({
  actionType:  z.nativeEnum(AuditActionType).optional(),
  performedBy: z.string().optional(),
  from:        z.string().optional(),
  to:          z.string().optional(),
  limit:       z.coerce.number().int().min(1).max(200).default(50),
  offset:      z.coerce.number().int().min(0).default(0),
});

export const listLedgerQuerySchema = z.object({
  type:        z.nativeEnum(LedgerType).optional(),
  direction:   z.nativeEnum(LedgerDirection).optional(),
  performedBy: z.string().optional(),
  from:        z.string().optional(),
  to:          z.string().optional(),
  limit:       z.coerce.number().int().min(1).max(200).default(50),
  offset:      z.coerce.number().int().min(0).default(0),
});

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;
export type ListLedgerQuery    = z.infer<typeof listLedgerQuerySchema>;
