import { useQuery } from '@tanstack/react-query';
import { api } from '@/src/lib/api';
import type { Table } from '@/src/lib/types';

export function useTables(restaurantId: string) {
  return useQuery<Table[]>({
    queryKey: ['tables', restaurantId],
    queryFn: () => api.get(`/api/restaurants/${restaurantId}/tables`),
    enabled: !!restaurantId,
  });
}
