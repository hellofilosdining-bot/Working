import React from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { format } from 'date-fns';
import { useRestaurantContext } from '@/src/context/RestaurantContext';
import { useDashboardSummary } from '@/src/hooks/useDashboard';
import { StatCard } from '@/src/components/dashboard/StatCard';
import { FullScreenSpinner } from '@/src/components/ui/Spinner';
import type { Order } from '@/src/lib/types';

export default function DashboardScreen() {
  const { restaurantId } = useRestaurantContext();
  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const { data, isLoading, error, refetch } = useDashboardSummary(
    restaurantId,
    dayStart.toISOString(),
    dayEnd.toISOString(),
  );
  const [refreshing, setRefreshing] = React.useState(false);

  const onRefresh = async () => { setRefreshing(true); await refetch(); setRefreshing(false); };

  if (isLoading) return <FullScreenSpinner />;

  const orders: Order[] = data?.recentOrders ?? [];
  const metrics = data?.metrics;
  const averageOrder = metrics && metrics.revenueOrderCount > 0
    ? metrics.revenue / metrics.revenueOrderCount
    : 0;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>Operations Dashboard</Text>
        <Text style={styles.date}>{format(dayStart, 'EEEE, MMMM d')}</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {error ? (
          <Text style={styles.error}>Could not load today’s dashboard: {error.message}</Text>
        ) : (
        <>
        <View style={styles.statsGrid}>
          <View style={styles.statCell}><StatCard label="Orders" value={metrics?.orderCount ?? 0} accent="#2563eb" sub="placed today" /></View>
          <View style={styles.statCell}><StatCard label="Revenue" value={`₹${(metrics?.revenue ?? 0).toFixed(2)}`} accent="#16a34a" sub="recorded today" /></View>
          <View style={styles.statCell}><StatCard label="Costs" value={`₹${(metrics?.operatingCosts ?? 0).toFixed(2)}`} accent="#dc2626" sub="ledger outflows" /></View>
          <View style={styles.statCell}><StatCard label="Cancellations" value={metrics?.cancellationCount ?? 0} accent="#d97706" sub="orders and batches" /></View>
          <View style={styles.statCell}><StatCard label="Refunds" value={`₹${(metrics?.refunds ?? 0).toFixed(2)}`} accent="#7c3aed" sub={`${metrics?.refundCount ?? 0} recorded today`} /></View>
          <View style={styles.statCell}><StatCard label="Average sale" value={`₹${averageOrder.toFixed(2)}`} accent="#0891b2" sub="per payment today" /></View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Today’s Orders</Text>
          {orders.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>No orders placed today yet.</Text>
            </View>
          ) : (
            orders.map((o) => (
              <View key={o.id} style={styles.orderRow}>
                <View>
                  <Text style={styles.orderTable}>Table {o.tableNumber ?? '—'}</Text>
                  <Text style={styles.orderItems}>{o.items.length} items</Text>
                </View>
                <View style={styles.orderRight}>
                  <Text style={styles.orderStatus}>{o.status.toUpperCase()}</Text>
                  <Text style={styles.orderTotal}>₹{parseFloat(o.total).toFixed(0)}</Text>
                </View>
              </View>
            ))
          )}
        </View>
        </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: '#f9fafb' },
  header: {
    paddingHorizontal: 24, paddingVertical: 18,
    backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e5e7eb',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  title: { fontSize: 20, fontWeight: '800', color: '#111827' },
  date:  { fontSize: 14, color: '#6b7280' },
  scroll:{ flex: 1 },
  statsGrid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 12, padding: 20,
  },
  statCell: { width: '31%', minWidth: 180 },
  error: { margin: 20, padding: 14, borderRadius: 10, backgroundColor: '#fef2f2', color: '#b91c1c' },
  section: { paddingHorizontal: 20, paddingBottom: 20 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#374151', marginBottom: 12 },
  empty: { backgroundColor: '#ffffff', borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', padding: 32, alignItems: 'center' },
  emptyText: { color: '#9ca3af', fontSize: 14 },
  orderRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#ffffff', borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb',
    paddingHorizontal: 18, paddingVertical: 14, marginBottom: 8,
  },
  orderTable:  { fontSize: 16, fontWeight: '700', color: '#111827' },
  orderItems:  { fontSize: 13, color: '#6b7280', marginTop: 3 },
  orderRight:  { alignItems: 'flex-end' },
  orderStatus: { fontSize: 11, fontWeight: '700', color: '#2563eb', letterSpacing: 0.5 },
  orderTotal:  { fontSize: 16, fontWeight: '700', color: '#111827', marginTop: 3 },
});
