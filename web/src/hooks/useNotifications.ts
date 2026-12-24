'use client';
import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { get, patch } from '@/lib/api';
import type { Notification, NotificationListResponse } from '@/lib/types';

const BASE = '/api/v1/notifications';

export function useUnreadCount(restaurantId?: string) {
  const qs = restaurantId ? `?restaurantId=${restaurantId}` : '';
  return useQuery<{ count: number }>({
    queryKey: ['notifications-unread', restaurantId],
    queryFn:  ({ signal }) => get(`${BASE}/unread-count${qs}`, { signal }),
    refetchInterval: 30_000,
    staleTime:       15_000,
  });
}

export function useNotifications(params: {
  restaurantId?: string;
  unreadOnly?: boolean;
  limit?: number;
  offset?: number;
} = {}) {
  const qs = new URLSearchParams();
  if (params.restaurantId) qs.set('restaurantId', params.restaurantId);
  if (params.unreadOnly)   qs.set('unreadOnly', 'true');
  qs.set('limit',  String(params.limit  ?? 30));
  qs.set('offset', String(params.offset ?? 0));

  return useQuery<NotificationListResponse>({
    queryKey: ['notifications', params],
    queryFn:  ({ signal }) => get(`${BASE}?${qs}`, { signal }),
    staleTime: 15_000,
  });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => patch<Notification>(`${BASE}/${id}/read`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['notifications-unread'] });
    },
  });
}

export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (restaurantId?: string) =>
      patch<{ updated: number }>(`${BASE}/read-all`, { restaurantId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['notifications-unread'] });
    },
  });
}

/** Shows a toast when the unread count increases (new notification arrived). */
export function useNewNotificationToast(restaurantId?: string) {
  const { data } = useUnreadCount(restaurantId);
  const prevCount = useRef<number | null>(null);

  useEffect(() => {
    const count = data?.count ?? 0;
    if (prevCount.current !== null && count > prevCount.current) {
      toast.info('You have new notifications', { id: 'new-notification' });
    }
    prevCount.current = count;
  }, [data?.count]);
}
