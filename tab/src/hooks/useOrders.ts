import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/src/lib/api';
import type { Order, OrdersListResponse, OrderStatus, BatchStatus } from '@/src/lib/types';

export function useOrders(restaurantId: string, params: Record<string, string | number> = {}) {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  return useQuery<OrdersListResponse>({
    queryKey: ['orders', restaurantId, params],
    queryFn: () => api.get(`/api/restaurants/${restaurantId}/orders${qs ? `?${qs}` : ''}`),
    enabled: !!restaurantId,
    refetchInterval: 15_000,
  });
}

export function useUpdateBatchStatus(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, batchId, status }: { orderId: string; batchId: string; status: BatchStatus }) =>
      api.patch<unknown>(`/api/restaurants/${restaurantId}/orders/${orderId}/batches/${batchId}/status`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders', restaurantId] }),
  });
}

export function useUpdateOrderStatus(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: OrderStatus }) =>
      api.patch<Order>(`/api/restaurants/${restaurantId}/orders/${orderId}/status`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders', restaurantId] }),
  });
}

export function useCancelOrder(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId }: { orderId: string }) =>
      api.patch<Order>(`/api/restaurants/${restaurantId}/orders/${orderId}/cancel`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders', restaurantId] }),
  });
}

export function useCancelBatch(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, batchId }: { orderId: string; batchId: string }) =>
      api.patch<Order>(`/api/restaurants/${restaurantId}/orders/${orderId}/batches/${batchId}/cancel`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders', restaurantId] }),
  });
}

export function useUpdatePaymentStatus(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, paymentStatus }: { orderId: string; paymentStatus: 'paid' }) =>
      api.patch<Order>(`/api/restaurants/${restaurantId}/orders/${orderId}/payment`, { paymentStatus }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders', restaurantId] }),
  });
}
