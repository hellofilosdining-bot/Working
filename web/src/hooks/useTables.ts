import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { get, post, patch, del, rPath } from '@/lib/api';
import type { Table } from '@/lib/types';

export function useTables(restaurantId: string) {
  return useQuery({
    queryKey: ['tables', restaurantId],
    queryFn: async ({ signal }) => {
      if (!restaurantId) return [];
      return get<Table[]>(rPath(restaurantId, '/tables'), { signal });
    },
    enabled: !!restaurantId,
    staleTime: 30_000,
    retry: false,
  });
}

export function useCreateTable(restaurantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; capacity: number; isOwnerTable?: boolean; isActive?: boolean }) =>
      post<Table>(rPath(restaurantId, '/tables'), data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tables', restaurantId] });
    },
  });
}

export function useUpdateTable(restaurantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tableId, ...data }: {
      tableId: string;
      name?: string;
      capacity?: number;
      isOwnerTable?: boolean;
      isActive?: boolean;
    }) =>
      patch<Table>(rPath(restaurantId, `/tables/${tableId}`), data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tables', restaurantId] });
    },
  });
}

export function useDeleteTable(restaurantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tableId: string) =>
      del(rPath(restaurantId, `/tables/${tableId}`)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tables', restaurantId] });
    },
  });
}
