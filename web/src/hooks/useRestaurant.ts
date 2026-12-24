'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { get, patch } from '@/lib/api';
import type { Restaurant, RestaurantWithRole } from '@/lib/types';

export interface UpdateRestaurantInput {
  name: string;
  address: string;
  phone: string;
  gstNumber: string | null;
}

export function useMyRestaurants(enabled = true) {
  return useQuery<RestaurantWithRole[]>({
    queryKey: ['restaurants'],
    queryFn: ({ signal }) => get('/api/v1/restaurants', { signal }),
    staleTime: 5 * 60_000,
    enabled,
    retry: false,
  });
}

export function useRestaurant(restaurantId: string) {
  return useQuery<Restaurant>({
    queryKey: ['restaurant', restaurantId],
    queryFn: ({ signal }) => get(`/api/v1/restaurants/${restaurantId}`, { signal }),
    enabled: !!restaurantId,
    staleTime: 5 * 60_000,
  });
}

export function useUpdateRestaurant(restaurantId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateRestaurantInput) =>
      patch<Restaurant>(`/api/v1/restaurants/${restaurantId}`, input),
    onSuccess: (updatedRestaurant) => {
      queryClient.setQueryData(['restaurant', restaurantId], updatedRestaurant);
      queryClient.setQueryData<RestaurantWithRole[]>(['restaurants'], (restaurants) =>
        restaurants?.map((restaurant) =>
          restaurant.id === restaurantId ? { ...restaurant, ...updatedRestaurant } : restaurant,
        ),
      );
    },
  });
}
