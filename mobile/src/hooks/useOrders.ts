import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/src/lib/api';
import type { Order, OrdersListResponse, OrderStatus, BatchStatus } from '@/src/lib/types';

// ── Queries ───────────────────────────────────────────────────────────────────

export function useOrders(restaurantId: string, params: Record<string, string | number> = {}) {
  const qs = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)])
  ).toString();

  return useQuery<OrdersListResponse>({
    queryKey: ['orders', restaurantId, params],
    queryFn: () => api.get(`/api/restaurants/${restaurantId}/orders${qs ? `?${qs}` : ''}`),
    enabled: !!restaurantId,
  });
}

export function useOrdersByTable(restaurantId: string, tableNumber: string) {
  return useQuery<OrdersListResponse>({
    queryKey: ['orders', restaurantId, 'table', tableNumber],
    queryFn: () => api.get(
      `/api/restaurants/${restaurantId}/orders?tableNumber=${encodeURIComponent(tableNumber)}&limit=5`
    ),
    enabled: !!restaurantId && !!tableNumber,
    refetchInterval: 10_000,
  });
}

// ── Mutations ─────────────────────────────────────────────────────────────────

export function useCreateOrder(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      tableNumber: string;
      items: { menuItemId: string; quantity: number }[];
      allowMissingRecipes?: boolean;
      idempotencyKey: string;
    }) => api.post<Order>(`/api/restaurants/${restaurantId}/orders`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
    },
  });
}

export function useAddOrderItems(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, items, allowMissingRecipes }: {
      orderId: string;
      items: { menuItemId: string; quantity: number }[];
      allowMissingRecipes?: boolean;
    }) => api.post<Order>(`/api/restaurants/${restaurantId}/orders/${orderId}/items`, {
      items,
      allowMissingRecipes,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
    },
  });
}

export function useUpdateOrderStatus(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: OrderStatus }) =>
      api.patch<Order>(`/api/restaurants/${restaurantId}/orders/${orderId}/status`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
    },
  });
}

export function useCancelOrder(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId }: { orderId: string }) =>
      api.patch<Order>(`/api/restaurants/${restaurantId}/orders/${orderId}/cancel`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
    },
  });
}

export function useUpdateBatchStatus(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, batchId, status }: {
      orderId: string;
      batchId: string;
      status: BatchStatus;
    }) => api.patch<unknown>(
      `/api/restaurants/${restaurantId}/orders/${orderId}/batches/${batchId}/status`,
      { status }
    ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
    },
  });
}

export function useCancelBatch(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, batchId }: { orderId: string; batchId: string }) =>
      api.patch<Order>(`/api/restaurants/${restaurantId}/orders/${orderId}/batches/${batchId}/cancel`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
    },
  });
}

export function useUpdatePaymentStatus(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, paymentStatus }: { orderId: string; paymentStatus: 'paid' | 'refunded' }) =>
      api.patch<Order>(`/api/restaurants/${restaurantId}/orders/${orderId}/payment`, { paymentStatus }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
    },
  });
}
