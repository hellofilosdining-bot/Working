'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { del, get, patch, post, rPath } from '@/lib/api';
import type { SalaryListResponse, SalaryRecord } from '@/lib/types';

export interface ListSalaryParams {
  salaryMonth?: string;
  status?: 'pending' | 'paid' | 'overdue';
  staffId?: string;
  limit?: number;
  offset?: number;
}

export function useSalaryList(restaurantId: string, params: ListSalaryParams = {}) {
  const qs = new URLSearchParams();
  if (params.salaryMonth) qs.set('salaryMonth', params.salaryMonth);
  if (params.status)      qs.set('status', params.status);
  if (params.staffId)     qs.set('staffId', params.staffId);
  qs.set('limit',  String(params.limit  ?? 50));
  qs.set('offset', String(params.offset ?? 0));

  return useQuery<SalaryListResponse>({
    queryKey: ['salary', restaurantId, params],
    queryFn: ({ signal }) => get(rPath(restaurantId, `/salary?${qs}`), { signal }),
    enabled: !!restaurantId,
  });
}

export function useSalaryRecord(restaurantId: string, recordId: string) {
  return useQuery<SalaryRecord>({
    queryKey: ['salary', restaurantId, recordId],
    queryFn: ({ signal }) => get(rPath(restaurantId, `/salary/${recordId}`), { signal }),
    enabled: !!restaurantId && !!recordId,
  });
}

export function useGenerateSalary(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (salaryMonth: string) =>
      post<{ created: number; skipped: number }>(
        rPath(restaurantId, '/salary/generate'),
        { salaryMonth },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['salary', restaurantId] });
    },
  });
}

export function useAddAdjustment(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      recordId,
      type,
      amount,
      reason,
    }: {
      recordId: string;
      type: 'bonus' | 'deduction';
      amount: number;
      reason: string;
    }) =>
      post<SalaryRecord>(
        rPath(restaurantId, `/salary/${recordId}/adjustments`),
        { type, amount, reason },
      ),
    onSuccess: (_, { recordId }) => {
      qc.invalidateQueries({ queryKey: ['salary', restaurantId] });
      qc.invalidateQueries({ queryKey: ['salary', restaurantId, recordId] });
    },
  });
}

export function useRemoveAdjustment(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ recordId, index }: { recordId: string; index: number }) =>
      del<SalaryRecord>(rPath(restaurantId, `/salary/${recordId}/adjustments/${index}`)),
    onSuccess: (_, { recordId }) => {
      qc.invalidateQueries({ queryKey: ['salary', restaurantId] });
      qc.invalidateQueries({ queryKey: ['salary', restaurantId, recordId] });
    },
  });
}

export function useMarkSalaryPaid(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ recordId, feedback }: { recordId: string; feedback?: string }) =>
      patch<SalaryRecord>(rPath(restaurantId, `/salary/${recordId}/pay`), { feedback }),
    onSuccess: (_, { recordId }) => {
      qc.invalidateQueries({ queryKey: ['salary', restaurantId] });
      qc.invalidateQueries({ queryKey: ['salary', restaurantId, recordId] });
    },
  });
}
