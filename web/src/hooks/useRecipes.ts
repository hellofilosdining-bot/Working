'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { del, get, post, rPath } from '@/lib/api';
import type { RecipeLine } from '@/lib/types';

export function useAllRecipes(restaurantId: string) {
  return useQuery<RecipeLine[]>({
    queryKey: ['recipes', restaurantId],
    queryFn: ({ signal }) => get(rPath(restaurantId, '/recipes'), { signal }),
    enabled: !!restaurantId,
    staleTime: 2 * 60_000,
  });
}

export function useRecipesForMenuItem(restaurantId: string, menuItemId: string) {
  return useQuery<RecipeLine[]>({
    queryKey: ['recipes', restaurantId, menuItemId],
    queryFn: ({ signal }) => get(rPath(restaurantId, `/recipes/${menuItemId}`), { signal }),
    enabled: !!restaurantId && !!menuItemId,
  });
}

export function useUpsertRecipeBulk(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      menuItemId: string;
      ingredients: { inventoryItemId: string; quantityRequiredPerUnit: number }[];
    }) => post(rPath(restaurantId, '/recipes/bulk'), payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['recipes', restaurantId] });
    },
  });
}

export function useDeleteRecipeLine(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { menuItemId: string; inventoryItemId: string }) =>
      post(rPath(restaurantId, '/recipes/line'), payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['recipes', restaurantId] });
    },
  });
}
