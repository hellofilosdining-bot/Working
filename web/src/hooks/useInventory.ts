'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { get, patch, post, rPath } from '@/lib/api';
import type {
  AdjustmentReason,
  InventoryItem,
  InventoryLogsResponse,
  InventoryUnit,
  NetInventoryRow,
  RawBatch,
  WastageAnalyticsResponse,
} from '@/lib/types';

export function useInventoryItems(restaurantId: string) {
  return useQuery<InventoryItem[]>({
    queryKey: ['inventory-items', restaurantId],
    queryFn:  ({ signal }) => get(rPath(restaurantId, '/inventory/items'), { signal }),
    enabled:  !!restaurantId,
    staleTime: 60_000,
  });
}

export function useNetInventory(restaurantId: string) {
  return useQuery<NetInventoryRow[]>({
    queryKey:       ['net-inventory', restaurantId],
    queryFn:        ({ signal }) => get(rPath(restaurantId, '/inventory/net'), { signal }),
    enabled:        !!restaurantId,
    staleTime: 20_000,
    refetchInterval: 60_000,
  });
}

export function useRawBatches(restaurantId: string, itemId?: string, includeEmpty = false) {
  const qs = new URLSearchParams();
  if (itemId)      qs.set('itemId', itemId);
  if (includeEmpty) qs.set('includeEmpty', 'true');
  const queryString = qs.toString() ? `?${qs}` : '';

  return useQuery<RawBatch[]>({
    queryKey: ['raw-batches', restaurantId, itemId, includeEmpty],
    queryFn:  ({ signal }) => get(rPath(restaurantId, `/inventory/batches${queryString}`), { signal }),
    enabled:  !!restaurantId,
    staleTime: 30_000,
  });
}

export function useInventoryLogs(restaurantId: string, type: 'all' | 'processing' | 'adjustments' = 'all') {
  return useQuery<InventoryLogsResponse>({
    queryKey: ['inventory-logs', restaurantId, type],
    queryFn:  ({ signal }) => get(rPath(restaurantId, `/inventory/logs?type=${type}&limit=100`), { signal }),
    enabled:  !!restaurantId,
  });
}

export function useWastageAnalytics(
  restaurantId: string,
  params: {
    groupBy:    'staff' | 'supplier' | 'time';
    startDate?: string;
    endDate?:   string;
    itemId?:    string;
  },
) {
  const qs = new URLSearchParams({ groupBy: params.groupBy });
  if (params.startDate) qs.set('startDate', params.startDate);
  if (params.endDate)   qs.set('endDate',   params.endDate);
  if (params.itemId)    qs.set('itemId',     params.itemId);

  return useQuery<WastageAnalyticsResponse>({
    queryKey: ['wastage-analytics', restaurantId, params],
    queryFn:  ({ signal }) => get(rPath(restaurantId, `/inventory/analytics/wastage?${qs}`), { signal }),
    enabled:  !!restaurantId,
  });
}

export function useCreateInventoryItem(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { name: string; unit: InventoryUnit; requiresProcessing: boolean }) =>
      post<InventoryItem>(rPath(restaurantId, '/inventory/items'), payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory-items', restaurantId] });
      qc.invalidateQueries({ queryKey: ['net-inventory',   restaurantId] });
    },
  });
}

export function useUpdateInventoryItem(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, ...payload }: {
      itemId: string;
      name?: string;
      unit?: InventoryUnit;
      requiresProcessing?: boolean;
    }) => patch<InventoryItem>(rPath(restaurantId, `/inventory/items/${itemId}`), payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory-items', restaurantId] });
      qc.invalidateQueries({ queryKey: ['net-inventory', restaurantId] });
      qc.invalidateQueries({ queryKey: ['recipes', restaurantId] });
      qc.invalidateQueries({ queryKey: ['inventory-logs', restaurantId] });
    },
  });
}

export function useDeactivateInventoryItem(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) =>
      patch<InventoryItem>(rPath(restaurantId, `/inventory/items/${itemId}/deactivate`), {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory-items', restaurantId] });
      qc.invalidateQueries({ queryKey: ['net-inventory', restaurantId] });
      qc.invalidateQueries({ queryKey: ['raw-batches', restaurantId] });
      qc.invalidateQueries({ queryKey: ['recipes', restaurantId] });
      qc.invalidateQueries({ queryKey: ['inventory-logs', restaurantId] });
    },
  });
}

export function usePurchaseInventory(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      itemId:               string;
      quantity:             number;
      purchasePricePerUnit?: number;
      supplierName?:        string;
      idempotencyKey:       string;
    }) => post(rPath(restaurantId, '/inventory/purchase'), payload),
    onSuccess: () => {
      // Purchase creates raw batches — does NOT touch usable inventory
      qc.invalidateQueries({ queryKey: ['raw-batches',     restaurantId] });
      qc.invalidateQueries({ queryKey: ['inventory-logs',  restaurantId] });
    },
  });
}

export function useProcessInventory(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      rawBatchId:     string;
      inputQty:       number;
      usableQty:      number;
      actionType?:    'processing' | 'spoilage';
      idempotencyKey: string;
    }) => post(rPath(restaurantId, '/inventory/process'), payload),
    onSuccess: () => {
      // Process drains raw batches and adds to usable inventory
      qc.invalidateQueries({ queryKey: ['raw-batches',     restaurantId] });
      qc.invalidateQueries({ queryKey: ['net-inventory',   restaurantId] });
      qc.invalidateQueries({ queryKey: ['inventory-logs',  restaurantId] });
      qc.invalidateQueries({ queryKey: ['wastage-analytics', restaurantId] });
    },
  });
}

export function useAdjustInventory(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      itemId:             string;
      adjustmentQuantity: number;
      reason:             AdjustmentReason;
      idempotencyKey:     string;
    }) => post(rPath(restaurantId, '/inventory/adjust'), payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['net-inventory',  restaurantId] });
      qc.invalidateQueries({ queryKey: ['inventory-logs', restaurantId] });
    },
  });
}
