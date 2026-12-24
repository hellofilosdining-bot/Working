'use client';
import { useQuery } from '@tanstack/react-query';
import { get, rPath } from '@/lib/api';
import type { Order } from '@/lib/types';

export interface DashboardSummary {
  from: string;
  to: string;
  metrics: {
    orderCount: number;
    revenue: number;
    revenueOrderCount: number;
    operatingCosts: number;
    refunds: number;
    refundCount: number;
    cancellationCount: number;
  };
  recentOrders: Order[];
}

export function useDashboardSummary(restaurantId: string, from: string, to: string) {
  const query = new URLSearchParams({ from, to });

  return useQuery<DashboardSummary>({
    queryKey: ['dashboard-summary', restaurantId, from, to],
    queryFn: ({ signal }) =>
      get(rPath(restaurantId, `/dashboard/summary?${query}`), { signal }),
    enabled: !!restaurantId,
    refetchInterval: 30_000,
  });
}
