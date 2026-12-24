'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { get, post, rPath } from '@/lib/api';
import type {
  VarianceResponse,
  ClosingSessionsResponse,
  ExpectedRevenueResponse,
} from '@/lib/types';

export function useVarianceHistory(
  restaurantId: string,
  params: {
    from?: string;
    to?: string;
    onlyWithVariance?: boolean;
    limit?: number;
    offset?: number;
  } = {},
) {
  const qs = new URLSearchParams();
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  if (params.onlyWithVariance) qs.set('onlyWithVariance', 'true');
  qs.set('limit', String(params.limit ?? 50));
  qs.set('offset', String(params.offset ?? 0));

  return useQuery<VarianceResponse>({
    queryKey: ['variance', restaurantId, params],
    queryFn: ({ signal }) => get(rPath(restaurantId, `/inventory/variance?${qs}`), { signal }),
    enabled: !!restaurantId,
  });
}

export function useExpectedRevenue(restaurantId: string, date: string, enabled = true) {
  return useQuery<ExpectedRevenueResponse>({
    queryKey: ['expected-revenue', restaurantId, date],
    queryFn: ({ signal }) =>
      get(rPath(restaurantId, `/inventory/closing/expected-revenue?date=${date}`), { signal }),
    enabled: !!restaurantId && !!date && enabled,
  });
}

export function useClosingSessions(
  restaurantId: string,
  params: { limit?: number; offset?: number } = {},
  enabled = true,
) {
  const qs = new URLSearchParams();
  qs.set('limit', String(params.limit ?? 20));
  qs.set('offset', String(params.offset ?? 0));

  return useQuery<ClosingSessionsResponse>({
    queryKey: ['closing-sessions', restaurantId, params],
    queryFn: ({ signal }) =>
      get(rPath(restaurantId, `/inventory/closing/sessions?${qs}`), { signal }),
    enabled: !!restaurantId && enabled,
  });
}

export interface ClosingLineInput {
  itemId: string;
  actualQuantity: number;
  varianceNote?: string;
}

export function useCreateClosing(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      closingDate: string;
      items: ClosingLineInput[];
      actualCash?: number;
      actualOnlinePayments?: number;
      cashVarianceNote?: string;
    }) => post(rPath(restaurantId, '/inventory/closing'), payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['variance', restaurantId] });
      qc.invalidateQueries({ queryKey: ['net-inventory', restaurantId] });
      qc.invalidateQueries({ queryKey: ['closing-sessions', restaurantId] });
      qc.invalidateQueries({ queryKey: ['expected-revenue', restaurantId] });
    },
  });
}
