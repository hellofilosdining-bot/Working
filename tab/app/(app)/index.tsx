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
const PRIORITY: Record<BatchStatus, number> = { placed: 0, confirmed: 1, preparing: 2, ready: 3, delivered: 4, cancelled: 5 };
const LEGACY_NEXT_LABEL: Record<string, string> = {
  'pending→preparing': 'Confirm',
  'confirmed→preparing': 'Start Cooking',
  'preparing→ready': 'Mark Ready',
};

export default function KDSScreen() {
  const { restaurantId } = useRestaurantContext();
  const [showDone,   setShowDone]   = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const updateBatch  = useUpdateBatchStatus(restaurantId);
  const updateLegacy = useUpdateOrderStatus(restaurantId);
  const cancelOrder = useCancelOrder(restaurantId);
  const cancelBatch = useCancelBatch(restaurantId);

  const { data, isLoading, refetch } = useOrders(restaurantId, { paymentStatus: 'unpaid', limit: 200 });

  const onRefresh = async () => { setRefreshing(true); await refetch(); setRefreshing(false); };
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
  const withBatches = orders.filter((o) => (o.batches ?? []).length > 0);
  const legacy      = orders.filter((o) => (o.batches ?? []).length === 0 && !['ready','delivered','cancelled'].includes(o.status));

  type AugBatch = ReturnType<typeof withBatches[0]['batches'][0]> & { tableNumber?: string; orderId: string };

  const allBatches = withBatches.flatMap((o) =>
    (o.batches ?? []).map((b) => ({ ...b, tableNumber: o.tableNumber, orderId: o.id }))
  ) as AugBatch[];

  const active = allBatches.filter((b) => ACTIVE_BATCH.includes(b.status)).sort((a, b) => PRIORITY[a.status] - PRIORITY[b.status]);
  const done   = allBatches.filter((b) => DONE_BATCH.includes(b.status));
  const totalActive = active.length + legacy.length;

  const displayed = showDone ? [...active, ...done] : active;

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Kitchen Display System</Text>
          <Text style={styles.sub}>{totalActive} active{done.length > 0 ? ` · ${done.length} completed` : ''}</Text>
        </View>
        {done.length > 0 && (
          <TouchableOpacity onPress={() => setShowDone((v) => !v)} style={styles.toggleBtn}>
            <Text style={styles.toggleText}>{showDone ? 'Hide Completed' : 'Show Completed'}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* KDS grid — 3 columns in landscape */}
      {totalActive === 0 && !showDone ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>✓</Text>
          <Text style={styles.emptyTitle}>Kitchen clear!</Text>
          <Text style={styles.emptyText}>No active batches in the queue.</Text>
        </View>
      ) : (
        <FlatList
          data={displayed}
          keyExtractor={(b) => b.id}
          numColumns={3}
          contentContainerStyle={styles.grid}
          columnWrapperStyle={styles.row}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          renderItem={({ item }) => (
            <BatchCard
              batch={item}
              loading={updateBatch.isPending || cancelBatch.isPending}
              onCancel={() => confirmCancelBatch(item.orderId, item.id, item.sequence, item.tableNumber)}
              onAdvance={(to: BatchStatus) =>
                updateBatch.mutate({ orderId: item.orderId, batchId: item.id, status: to })
              }
            />
          )}
          ListFooterComponent={
            legacy.length > 0 ? (
              <View style={styles.legacySection}>
                <Text style={styles.legacyHeader}>LEGACY ORDERS (no batch tracking)</Text>
                {legacy.map((o) => {
                  const nextStatus = ({ pending: 'preparing', confirmed: 'preparing', preparing: 'ready' } as Record<string, OrderStatus>)[o.status];
                  return (
                    <View key={o.id} style={styles.legacyRow}>
                      <Text style={styles.legacyTable}>Table {o.tableNumber ?? '—'}</Text>
                      <View style={styles.legacyActions}>
                        <TouchableOpacity
                          style={styles.legacyBtn}
                          onPress={() => nextStatus && updateLegacy.mutate({ orderId: o.id, status: nextStatus })}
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
                })}
              </View>
            ) : null
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: '#f1f5f9' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 16,
    backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e5e7eb',
  },
  title:     { fontSize: 20, fontWeight: '800', color: '#111827' },
  sub:       { fontSize: 13, color: '#6b7280', marginTop: 3 },
  toggleBtn: { backgroundColor: '#f3f4f6', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  toggleText:{ fontSize: 14, fontWeight: '600', color: '#374151' },
  grid:      { padding: 16 },
  row:       { gap: 14, marginBottom: 14, alignItems: 'flex-start' },
  empty:     { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyIcon: { fontSize: 56, marginBottom: 12 },
  emptyTitle:{ fontSize: 20, fontWeight: '700', color: '#374151' },
  emptyText: { fontSize: 14, color: '#9ca3af', marginTop: 6 },
  legacySection: { padding: 16 },
  legacyHeader:  { fontSize: 11, fontWeight: '700', color: '#9ca3af', letterSpacing: 0.8, marginBottom: 10 },
  legacyRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#ffffff', borderRadius: 10, padding: 14, marginBottom: 8,
  },
  legacyTable:   { fontSize: 16, fontWeight: '700', color: '#111827' },
  legacyBtn:     { backgroundColor: '#111827', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 9 },
  legacyBtnText: { color: '#fff', fontWeight: '600' },
  legacyActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cancelBtn: { backgroundColor: '#fee2e2', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9 },
  cancelBtnText: { color: '#b91c1c', fontWeight: '700', fontSize: 13 },
});
