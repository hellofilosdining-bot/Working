'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { del, get, patch, post, rPath } from '@/lib/api';
import type { BatchStatus, Order, OrderBatch, OrderStatus, OrdersListResponse, OrderType, PaymentStatus } from '@/lib/types';

interface ListOrdersParams {
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  orderType?: OrderType;
  limit?: number;
  offset?: number;
}

export function useOrders(restaurantId: string, params: ListOrdersParams = {}) {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.paymentStatus) qs.set('paymentStatus', params.paymentStatus);
  if (params.orderType) qs.set('orderType', params.orderType);
  qs.set('limit', String(params.limit ?? 50));
  qs.set('offset', String(params.offset ?? 0));

  return useQuery<OrdersListResponse>({
    queryKey: ['orders', restaurantId, params],
    queryFn: ({ signal }) => get(rPath(restaurantId, `/orders?${qs}`), { signal }),
    enabled: !!restaurantId,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

/** Fetches active (unpaid) takeaway orders and polls every 15 s. */
export function useTakeawayOrders(restaurantId: string) {
  const qs = new URLSearchParams({ orderType: 'TAKEAWAY', paymentStatus: 'unpaid', limit: '50', offset: '0' });
  return useQuery<OrdersListResponse>({
    queryKey: ['orders', restaurantId, { orderType: 'TAKEAWAY', paymentStatus: 'unpaid' }],
    queryFn: ({ signal }) => get(rPath(restaurantId, `/orders?${qs}`), { signal }),
    enabled: !!restaurantId,
    refetchInterval: 15_000,
    staleTime: 8_000,
  });
}
/** Fetches active (unpaid) orders for a specific table and polls every 8 s. */
export function useOrdersByTable(restaurantId: string, tableNumber: string) {
  const qs = new URLSearchParams({ tableNumber, paymentStatus: 'unpaid', limit: '50', offset: '0' });
  return useQuery<OrdersListResponse>({
    queryKey: ['orders', restaurantId, { tableNumber }],
    queryFn: ({ signal }) => get(rPath(restaurantId, `/orders?${qs}`), { signal }),
    enabled: !!restaurantId && !!tableNumber,
    refetchInterval: 15_000,
    staleTime: 8_000,
  });
}

export function useOrder(restaurantId: string, orderId: string) {
  return useQuery<Order>({
    queryKey: ['order', restaurantId, orderId],
    queryFn: ({ signal }) => get(rPath(restaurantId, `/orders/${orderId}`), { signal }),
    enabled: !!restaurantId && !!orderId,
    staleTime: 10_000,
    refetchInterval: 20_000,
  });
}

export interface CreateOrderPayload {
  tableNumber?: string;
  notes?: string;
  orderType?: OrderType;
  customerName?: string;
  customerPhone?: string;
  items: { menuItemId: string; quantity: number; notes?: string }[];
  allowMissingRecipes?: boolean;
  idempotencyKey: string;
}

export function useCreateOrder(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateOrderPayload) =>
      post<{ order: Order }>(rPath(restaurantId, '/orders'), payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
    },
  });
}

export function useUpdateOrderStatus(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: OrderStatus }) =>
      patch<Order>(rPath(restaurantId, `/orders/${orderId}/status`), { status }),
    onSuccess: (_, { orderId }) => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
      qc.invalidateQueries({ queryKey: ['order', restaurantId, orderId] });
    },
  });
}

export function useCancelOrder(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId }: { orderId: string }) =>
      patch<Order>(rPath(restaurantId, `/orders/${orderId}/cancel`), {}),
    onSuccess: (_, { orderId }) => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
      qc.invalidateQueries({ queryKey: ['order', restaurantId, orderId] });
    },
  });
}

export function useCancelBatch(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, batchId }: { orderId: string; batchId: string }) =>
      patch<Order>(rPath(restaurantId, `/orders/${orderId}/batches/${batchId}/cancel`), {}),
    onSuccess: (_, { orderId }) => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
      qc.invalidateQueries({ queryKey: ['order', restaurantId, orderId] });
    },
  });
}

export function useUpdatePaymentStatus(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, paymentStatus }: { orderId: string; paymentStatus: PaymentStatus }) =>
      patch<Order>(rPath(restaurantId, `/orders/${orderId}/payment`), { paymentStatus }),
    onSuccess: (_, { orderId }) => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
      qc.invalidateQueries({ queryKey: ['order', restaurantId, orderId] });
    },
  });
}

export function useGenerateBill(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, discountPercent }: { orderId: string; discountPercent: number }) =>
      post<Order>(rPath(restaurantId, `/orders/${orderId}/bill`), { discountPercent }),
    onSuccess: (order) => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
      qc.invalidateQueries({ queryKey: ['order', restaurantId, order.id] });
    },
  });
}

export interface AddOrderItemsPayload {
  items: { menuItemId: string; quantity: number; notes?: string }[];
  allowMissingRecipes?: boolean;
}

export function useAddOrderItems(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, ...payload }: { orderId: string } & AddOrderItemsPayload) =>
      post<Order>(rPath(restaurantId, `/orders/${orderId}/items`), payload),
    onSuccess: (_, { orderId }) => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
      qc.invalidateQueries({ queryKey: ['order', restaurantId, orderId] });
    },
  });
}

export function useRemoveOrderItem(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, itemId }: { orderId: string; itemId: string }) =>
      del<Order>(rPath(restaurantId, `/orders/${orderId}/items/${itemId}`)),
    onSuccess: (_, { orderId }) => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
      qc.invalidateQueries({ queryKey: ['order', restaurantId, orderId] });
    },
  });
}

export function useUpdateOrderItemQty(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, itemId, quantity }: { orderId: string; itemId: string; quantity: number }) =>
      patch<Order>(rPath(restaurantId, `/orders/${orderId}/items/${itemId}`), { quantity }),
    onSuccess: (_, { orderId }) => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
      qc.invalidateQueries({ queryKey: ['order', restaurantId, orderId] });
    },
  });
}

export function useUpdateBatchStatus(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, batchId, status }: { orderId: string; batchId: string; status: BatchStatus }) =>
      patch<OrderBatch>(rPath(restaurantId, `/orders/${orderId}/batches/${batchId}/status`), { status }),
    onSuccess: (_, { orderId }) => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
      qc.invalidateQueries({ queryKey: ['order', restaurantId, orderId] });
    },
  });
}
