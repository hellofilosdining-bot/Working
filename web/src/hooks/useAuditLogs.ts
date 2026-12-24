'use client';
import { useQuery } from '@tanstack/react-query';
import { get } from '@/lib/api';
import type { AuditActionType, AuditLog, FinancialLedgerEntry, LedgerDirection, LedgerType } from '@/lib/types';

// ── Operational Audit Logs ────────────────────────────────────────────────────

export interface AuditLogsParams {
  actionType?:  AuditActionType;
  performedBy?: string;
  from?:        string;
  to?:          string;
  limit?:       number;
  offset?:      number;
}

interface AuditLogsResponse {
  records: AuditLog[];
  total:   number;
  limit:   number;
  offset:  number;
}

export function useAuditLogs(restaurantId: string, params: AuditLogsParams = {}) {
  const qs = new URLSearchParams();
  if (params.actionType)  qs.set('actionType',  params.actionType);
  if (params.performedBy) qs.set('performedBy', params.performedBy);
  if (params.from)        qs.set('from',        params.from);
  if (params.to)          qs.set('to',          params.to);
  qs.set('limit',  String(params.limit  ?? 50));
  qs.set('offset', String(params.offset ?? 0));

  return useQuery<AuditLogsResponse>({
    queryKey: ['audit-logs', restaurantId, params],
    queryFn:  ({ signal }) => get(`/api/v1/restaurants/${restaurantId}/audit-logs?${qs}`, { signal }),
    enabled:  !!restaurantId,
  });
}

// ── Financial Ledger ──────────────────────────────────────────────────────────

export interface LedgerParams {
  type?:        LedgerType;
  direction?:   LedgerDirection;
  performedBy?: string;
  from?:        string;
  to?:          string;
  limit?:       number;
  offset?:      number;
}

interface LedgerResponse {
  records: FinancialLedgerEntry[];
  total:   number;
  limit:   number;
  offset:  number;
}

export function useLedger(restaurantId: string, params: LedgerParams = {}) {
  const qs = new URLSearchParams();
  if (params.type)        qs.set('type',        params.type);
  if (params.direction)   qs.set('direction',   params.direction);
  if (params.performedBy) qs.set('performedBy', params.performedBy);
  if (params.from)        qs.set('from',        params.from);
  if (params.to)          qs.set('to',          params.to);
  qs.set('limit',  String(params.limit  ?? 50));
  qs.set('offset', String(params.offset ?? 0));

  return useQuery<LedgerResponse>({
    queryKey: ['ledger', restaurantId, params],
    queryFn:  ({ signal }) => get(`/api/v1/restaurants/${restaurantId}/audit-logs/ledger?${qs}`, { signal }),
    enabled:  !!restaurantId,
  });
}
