import { useQuery } from '@tanstack/react-query';
import { api } from '@/src/lib/api';
import type { Order } from '@/src/lib/types';

interface DashboardSummary {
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
  const query = new URLSearchParams({ from, to }).toString();

  return useQuery<DashboardSummary>({
    queryKey: ['dashboard-summary', restaurantId, from, to],
    queryFn: async () => {
      const response = await api.get<{ data: DashboardSummary }>(
        `/api/restaurants/${restaurantId}/dashboard/summary?${query}`,
      );
      return response.data;
    },
    enabled: !!restaurantId,
    refetchInterval: 30_000,
  });
}
