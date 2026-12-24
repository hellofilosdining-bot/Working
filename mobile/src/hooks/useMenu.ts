import { useQuery } from '@tanstack/react-query';
import { api } from '@/src/lib/api';
import type { MenuItem } from '@/src/lib/types';

export function useMenuItems(restaurantId: string) {
  return useQuery<MenuItem[]>({
    queryKey: ['menu', restaurantId],
    queryFn: () => api.get(`/api/restaurants/${restaurantId}/menu`),
    enabled: !!restaurantId,
    staleTime: 5 * 60_000,
    refetchInterval: 15_000,
  });
}
