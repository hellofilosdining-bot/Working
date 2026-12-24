import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRestaurantContext } from '@/src/context/RestaurantContext';
import { useCancelBatch, useCancelOrder, useOrders, useUpdateBatchStatus, useUpdateOrderStatus } from '@/src/hooks/useOrders';
import { BatchCard } from '@/src/components/kds/BatchCard';
import { FullScreenSpinner } from '@/src/components/ui/Spinner';
import type { BatchStatus, OrderStatus } from '@/src/lib/types';

const ACTIVE_BATCH: BatchStatus[]  = ['placed', 'confirmed', 'preparing'];
const DONE_BATCH:   BatchStatus[]  = ['ready', 'delivered'];
const BATCH_PRIORITY: Record<BatchStatus, number> = {
  placed: 0, confirmed: 1, preparing: 2, ready: 3, delivered: 4, cancelled: 5,
};
const LEGACY_NEXT_LABEL: Record<string, string> = {
  'pending→preparing': 'Confirm',
  'confirmed→preparing': 'Start Cooking',
  'preparing→ready': 'Mark Ready',
};

export default function KDSScreen() {
  const { restaurantId } = useRestaurantContext();
  const [showDone,    setShowDone]    = useState(false);
  const [refreshing,  setRefreshing]  = useState(false);
  const updateBatch  = useUpdateBatchStatus(restaurantId);
  const updateStatus = useUpdateOrderStatus(restaurantId);
  const cancelOrder = useCancelOrder(restaurantId);
  const cancelBatch = useCancelBatch(restaurantId);

  const { data, isLoading, refetch } = useOrders(restaurantId, { paymentStatus: 'unpaid', limit: 200 });

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const confirmCancelOrder = (orderId: string, tableNumber?: string) => {
    Alert.alert(
      'Cancel this order?',
      `This cancels the entire order${tableNumber ? ` for Table ${tableNumber}` : ''}.`,
      [
        { text: 'Keep order', style: 'cancel' },
        {
          text: 'Cancel order',
          style: 'destructive',
          onPress: () => {
            void cancelOrder.mutateAsync({ orderId }).catch((error: unknown) => {
              Alert.alert('Cancel failed', error instanceof Error ? error.message : 'Could not cancel order.');
            });
          },
        },
      ],
    );
  };

  const confirmCancelBatch = (
    orderId: string,
    batchId: string,
    sequence: number,
    tableNumber?: string,
  ) => {
    Alert.alert(
      `Cancel Batch #${sequence}?`,
      `This removes the batch items from the bill and restores stock. Other batches${tableNumber ? ` for Table ${tableNumber}` : ''} will stay unchanged.`,
      [
        { text: 'Keep batch', style: 'cancel' },
        {
          text: 'Cancel batch',
          style: 'destructive',
          onPress: () => {
            void cancelBatch.mutateAsync({ orderId, batchId }).catch((error: unknown) => {
              Alert.alert('Cancel failed', error instanceof Error ? error.message : 'Could not cancel batch.');
            });
          },
        },
      ],
    );
  };

  if (isLoading) return <FullScreenSpinner />;

  const orders = (data?.orders ?? []).filter((o) => o.status !== 'cancelled');
  const ordersWithBatches = orders.filter((o) => (o.batches ?? []).length > 0);
  const legacyActive      = orders.filter((o) => (o.batches ?? []).length === 0 && !['ready','delivered','cancelled'].includes(o.status));

  const allBatches = ordersWithBatches.flatMap((order) =>
    (order.batches ?? []).map((b) => ({ ...b, tableNumber: order.tableNumber, orderId: order.id }))
  );

  const active = allBatches
    .filter((b) => ACTIVE_BATCH.includes(b.status))
    .sort((a, b) => BATCH_PRIORITY[a.status] - BATCH_PRIORITY[b.status]);
  const done = allBatches
    .filter((b) => DONE_BATCH.includes(b.status))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  const totalActive = active.length + legacyActive.length;

  type ListItem = { type: 'batch'; id: string; batch: typeof active[0] }
                | { type: 'legacy'; id: string; order: typeof legacyActive[0] }
                | { type: 'done_header'; id: string }
                | { type: 'done_batch'; id: string; batch: typeof done[0] };

  const items: ListItem[] = [
    ...active.map((b) => ({ type: 'batch' as const, id: b.id, batch: b })),
    ...legacyActive.map((o) => ({ type: 'legacy' as const, id: o.id, order: o })),
    ...(showDone && done.length > 0 ? [
      { type: 'done_header' as const, id: '__done__' },
      ...done.map((b) => ({ type: 'done_batch' as const, id: `done_${b.id}`, batch: b })),
    ] : []),
  ];

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Kitchen Queue</Text>
          <Text style={styles.sub}>{totalActive} active{done.length > 0 ? ` · ${done.length} done` : ''}</Text>
        </View>
        {done.length > 0 && (
          <TouchableOpacity onPress={() => setShowDone((v) => !v)}>
            <Text style={styles.toggle}>{showDone ? 'Hide done' : 'Show done'}</Text>
          </TouchableOpacity>
        )}
      </View>

      {totalActive === 0 && !showDone ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>✓</Text>
          <Text style={styles.emptyTitle}>All clear!</Text>
          <Text style={styles.emptyText}>No active orders in the queue.</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2563eb" />}
          renderItem={({ item }) => {
            if (item.type === 'batch' || item.type === 'done_batch') {
              const b = item.batch;
              return (
                <BatchCard
                  batch={b}
                  tableNumber={b.tableNumber ?? undefined}
                  loading={updateBatch.isPending || cancelBatch.isPending}
                  onCancel={() => confirmCancelBatch(b.orderId, b.id, b.sequence, b.tableNumber ?? undefined)}
                  onAdvance={(to: BatchStatus) =>
                    updateBatch.mutate({ orderId: b.orderId, batchId: b.id, status: to })
                  }
                />
              );
            }
            if (item.type === 'done_header') {
              return (
                <View style={styles.divider}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerLabel}>COMPLETED</Text>
                  <View style={styles.dividerLine} />
                </View>
              );
            }
            // Legacy order
            const o = item.order;
            const nextStatus = ({ pending: 'preparing', confirmed: 'preparing', preparing: 'ready' } as Record<string, OrderStatus>)[o.status];
            return (
              <View style={styles.legacyCard}>
                <Text style={styles.legacyTable}>Table {o.tableNumber ?? '—'}</Text>
                <View style={styles.legacyActions}>
                  <TouchableOpacity
                    style={styles.legacyBtn}
                    onPress={() => nextStatus && updateStatus.mutate({ orderId: o.id, status: nextStatus })}
                  >
                    <Text style={styles.legacyBtnText}>
                      {nextStatus ? LEGACY_NEXT_LABEL[`${o.status}→${nextStatus}`] ?? nextStatus : 'Done'}
                    </Text>
                  </TouchableOpacity>
                  {o.status !== 'ready' && (
                    <TouchableOpacity style={styles.cancelBtn} onPress={() => confirmCancelOrder(o.id, o.tableNumber ?? undefined)}>
                      <Text style={styles.cancelBtnText}>Cancel</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: '#f9fafb' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 14,
    backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#f3f4f6',
  },
  title:  { fontSize: 18, fontWeight: '700', color: '#111827' },
  sub:    { fontSize: 13, color: '#6b7280', marginTop: 2 },
  toggle: { fontSize: 14, color: '#2563eb', fontWeight: '600' },
  list:   { padding: 12 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyIcon:  { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#374151' },
  emptyText:  { fontSize: 14, color: '#9ca3af', marginTop: 4, textAlign: 'center' },
  divider: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 12,
  },
  dividerLine:  { flex: 1, height: 1, backgroundColor: '#e5e7eb' },
  dividerLabel: { fontSize: 11, fontWeight: '700', color: '#9ca3af', letterSpacing: 0.5 },
  legacyCard: {
    backgroundColor: '#ffffff', borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb',
    padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 12,
  },
  legacyTable: { fontSize: 16, fontWeight: '700', color: '#111827' },
  legacyBtn: {
    backgroundColor: '#111827', borderRadius: 8,
    paddingHorizontal: 16, paddingVertical: 9,
  },
  legacyBtnText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  legacyActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cancelBtn: { backgroundColor: '#fee2e2', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9 },
  cancelBtnText: { color: '#b91c1c', fontWeight: '700', fontSize: 13 },
});
