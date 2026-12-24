'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { del, get, patch, post, rPath } from '@/lib/api';
import type { RestaurantMember, UserRole } from '@/lib/types';

export function useRestaurantUsers(restaurantId: string) {
  return useQuery<RestaurantMember[]>({
    queryKey: ['users', restaurantId],
    queryFn: ({ signal }) => get(rPath(restaurantId, '/users'), { signal }),
    enabled: !!restaurantId,
    staleTime: 60_000,
  });
}

export interface AddMemberResult {
  membership: RestaurantMember;
  tempPassword?: string;
  isNewAccount: boolean;
  passwordUpdated: boolean;
}

export function useAddUser(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { email: string; name: string; role: UserRole; password?: string }) =>
      post<AddMemberResult>(rPath(restaurantId, '/users'), payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users', restaurantId] }),
  });
}

export function useUpdateUserRole(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: UserRole }) =>
      patch(rPath(restaurantId, `/users/${userId}/role`), { role }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users', restaurantId] }),
  });
}

export function useUpdateUserPassword(restaurantId: string) {
  return useMutation({
    mutationFn: ({ userId, password }: { userId: string; password: string }) =>
      patch(rPath(restaurantId, `/users/${userId}/password`), { password }),
  });
}

export function useRemoveUser(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) =>
      del(rPath(restaurantId, `/users/${userId}`)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users', restaurantId] }),
  });
}
