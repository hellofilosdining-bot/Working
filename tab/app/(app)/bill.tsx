import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRestaurantContext } from '@/src/context/RestaurantContext';
import { useOrders, useUpdatePaymentStatus } from '@/src/hooks/useOrders';
import { FullScreenSpinner } from '@/src/components/ui/Spinner';
import { ApiResponseError } from '@/src/lib/api';
import type { Order } from '@/src/lib/types';

type Tab = 'unpaid' | 'paid';

function BillCard({
  order, restaurantId, onMarkPaid,
}: { order: Order; restaurantId: string; onMarkPaid: (id: string) => void }) {
  const isPaid      = order.paymentStatus === 'paid';
  const batches = order.batches ?? [];
  const batchedItemIds = new Set(batches.flatMap((batch) => batch.items.map((item) => item.id)));
  const hasUnbatchedItems = order.items.some((item) => !batchedItemIds.has(item.id));
  const allBatchesReady = batches.length > 0
    && !hasUnbatchedItems
    && batches.every((batch) => ['ready', 'delivered', 'cancelled'].includes(batch.status))
    && batches.some((batch) => ['ready', 'delivered'].includes(batch.status));
  const kitchenReady = batches.length > 0
    ? allBatchesReady || order.status === 'delivered'
    : ['ready', 'delivered'].includes(order.status);
  const canPay = kitchenReady && !isPaid && order.status !== 'cancelled';

  return (
    <View style={[styles.card, canPay && styles.cardUrgent]}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTable}>Table {order.tableNumber ?? '—'}</Text>
        <Text style={styles.cardTotal}>₹{parseFloat(order.total).toFixed(2)}</Text>
      </View>
      <Text style={styles.cardItems}>{order.items.length} item{order.items.length !== 1 ? 's' : ''}</Text>
      <Text style={[styles.cardStatus, { color: isPaid ? '#16a34a' : '#d97706' }]}>
        {isPaid ? 'PAID' : kitchenReady ? 'READY' : order.status.toUpperCase()}
      </Text>

      {canPay && (
        <TouchableOpacity
          style={styles.payBtn}
          activeOpacity={0.75}
          onPress={() => onMarkPaid(order.id)}
        >
          <Text style={styles.payBtnText}>Mark Paid</Text>
        </TouchableOpacity>
      )}
      {!kitchenReady && !isPaid && (
        <Text style={styles.waitText}>Waiting for all kitchen batches to be ready</Text>
      )}
    </View>
  );
}

export default function BillingScreen() {
  const { restaurantId } = useRestaurantContext();
  const [tab, setTab] = useState<Tab>('unpaid');
  const [refreshing, setRefreshing] = useState(false);

  const { data: unpaidData, isLoading: ul, refetch: ru } = useOrders(restaurantId, { paymentStatus: 'unpaid', limit: 100 });
  const { data: paidData,   isLoading: pl, refetch: rp } = useOrders(restaurantId, { paymentStatus: 'paid',   limit: 100 });
  const payMutation = useUpdatePaymentStatus(restaurantId);

  const onRefresh = async () => { setRefreshing(true); await Promise.all([ru(), rp()]); setRefreshing(false); };

  if (ul || pl) return <FullScreenSpinner />;

  const unpaid = (unpaidData?.orders ?? []).filter((o) => o.tableNumber && o.status !== 'cancelled');
  const paid   = (paidData?.orders   ?? []).filter((o) => o.tableNumber);
  const shown  = tab === 'unpaid' ? unpaid : paid;

  const handleMarkPaid = (orderId: string) => {
    Alert.alert('Confirm Payment', 'Mark this order as paid?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Mark Paid', style: 'default',
        onPress: async () => {
          try {
            await payMutation.mutateAsync({ orderId, paymentStatus: 'paid' });
          } catch (err: any) {
            Alert.alert('Error', err instanceof ApiResponseError ? err.message : 'Failed to update payment.');
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>Billing</Text>
        <View style={styles.tabs}>
          {(['unpaid', 'paid'] as Tab[]).map((t) => (
            <TouchableOpacity
              key={t}
              onPress={() => setTab(t)}
              style={[styles.tabBtn, tab === t && styles.tabBtnActive]}
            >
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
                {t === 'unpaid' ? `Unpaid (${unpaid.length})` : `Paid (${paid.length})`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <FlatList
        data={shown}
        keyExtractor={(o) => o.id}
        numColumns={3}
        contentContainerStyle={styles.grid}
        columnWrapperStyle={styles.row}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {tab === 'unpaid' ? 'All tables settled!' : 'No paid orders today.'}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <BillCard order={item} restaurantId={restaurantId} onMarkPaid={handleMarkPaid} />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: '#f9fafb' },
  header: {
    paddingHorizontal: 24, paddingVertical: 16,
    backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e5e7eb',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  title:       { fontSize: 20, fontWeight: '800', color: '#111827' },
  tabs:        { flexDirection: 'row', gap: 8 },
  tabBtn: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10,
    backgroundColor: '#f3f4f6',
  },
  tabBtnActive: { backgroundColor: '#2563eb' },
  tabText:      { fontSize: 14, fontWeight: '600', color: '#374151' },
  tabTextActive:{ color: '#ffffff' },
  grid:         { padding: 16 },
  row:          { gap: 14, marginBottom: 14, alignItems: 'flex-start' },
  card: {
    flex: 1,
    backgroundColor: '#ffffff', borderRadius: 14,
    borderWidth: 1, borderColor: '#e5e7eb', padding: 18,
  },
  cardUrgent:   { borderColor: '#f59e0b', borderWidth: 2 },
  cardHeader:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  cardTable:    { fontSize: 18, fontWeight: '800', color: '#111827' },
  cardTotal:    { fontSize: 18, fontWeight: '800', color: '#111827' },
  cardItems:    { fontSize: 13, color: '#6b7280' },
  cardStatus: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5, marginTop: 6, marginBottom: 12 },
  payBtn: {
    height: 48, borderRadius: 10, backgroundColor: '#16a34a',
    alignItems: 'center', justifyContent: 'center',
  },
  payBtnText:  { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  waitText:    { fontSize: 12, color: '#9ca3af', textAlign: 'center', marginTop: 4 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 60 },
  emptyText: { fontSize: 16, color: '#9ca3af' },
});
