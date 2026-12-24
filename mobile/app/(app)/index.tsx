'use client';
import React, { useCallback, useMemo, useState } from 'react';
import {
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useRestaurantContext } from '@/src/context/RestaurantContext';
import { useOrders } from '@/src/hooks/useOrders';
import { useTables } from '@/src/hooks/useTables';
import { TableGrid } from '@/src/components/pos/TableGrid';
import { FullScreenSpinner } from '@/src/components/ui/Spinner';
import type { Order } from '@/src/lib/types';

export default function TablesScreen() {
  const { restaurantId, role } = useRestaurantContext();
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);

  const { data: tablesData,  isLoading: tablesLoading,  refetch: refetchTables  } = useTables(restaurantId);
  const { data: ordersData,  isLoading: ordersLoading,  refetch: refetchOrders  } = useOrders(restaurantId, { paymentStatus: 'unpaid', limit: 200 });

  const tables       = tablesData ?? [];
  const activeOrders = useMemo(() => (ordersData?.orders ?? []).filter((o) => o.status !== 'cancelled') as Order[], [ordersData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refetchTables(), refetchOrders()]);
    setRefreshing(false);
  }, [refetchTables, refetchOrders]);

  const handleTableSelect = (name: string) => {
    if (role === 'waiter') {
      router.push({ pathname: '/(app)/pos', params: { table: name } });
    }
  };

  if (tablesLoading || ordersLoading) return <FullScreenSpinner />;

  const activeCount  = activeOrders.filter((o) => !['delivered'].includes(o.status)).length;

  return (
    <SafeAreaView style={styles.root}>
      {/* Header stats */}
      <View style={styles.header}>
        <Text style={styles.title}>Live Tables</Text>
        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statNum}>{activeCount}</Text>
            <Text style={styles.statLabel}>Active</Text>
          </View>
        </View>
      </View>

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2563eb" />}
        style={styles.scroll}
      >
        <TableGrid
          tables={tables}
          activeOrders={activeOrders}
          selectedTable=""
          onSelect={handleTableSelect}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: '#f9fafb' },
  header: {
    backgroundColor: '#ffffff', paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: '#f3f4f6',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  title:       { fontSize: 18, fontWeight: '700', color: '#111827' },
  stats:       { flexDirection: 'row', gap: 12 },
  stat: {
    alignItems: 'center', backgroundColor: '#f3f4f6',
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10,
  },
  statNum:     { fontSize: 18, fontWeight: '800', color: '#111827' },
  statLabel:   { fontSize: 10, color: '#6b7280', fontWeight: '600' },
  scroll:      { flex: 1 },
});
