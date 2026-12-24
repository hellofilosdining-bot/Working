import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBadge } from '@/src/components/ui/Badge';
import type { OrderBatch, BatchStatus } from '@/src/lib/types';
import { BATCH_TRANSITIONS } from '@/src/lib/types';

const NEXT_LABEL: Record<string, string> = {
  'placed→preparing':    'Confirm',
  'confirmed→preparing': 'Start Cooking',
  'preparing→ready':     'Mark Ready',
};

const RING_COLOR: Record<BatchStatus, string> = {
  placed:    '#f59e0b',
  confirmed: '#3b82f6',
  preparing: '#f97316',
  ready:     '#22c55e',
  delivered: '#d1d5db',
  cancelled: '#ef4444',
};

interface Props {
  batch: OrderBatch;
  tableNumber?: string;
  onAdvance: (to: BatchStatus) => void;
  onCancel?: () => void;
  loading: boolean;
}

export function BatchCard({ batch, tableNumber, onAdvance, onCancel, loading }: Props) {
  const nextStatuses = BATCH_TRANSITIONS[batch.status] ?? [];
  const ring = RING_COLOR[batch.status] ?? '#d1d5db';

  return (
    <View style={[styles.card, { borderColor: ring, borderWidth: batch.status === 'placed' ? 2 : 1 }]}>
      <View style={styles.header}>
        <StatusBadge status={batch.status} />
        <View style={styles.headerRight}>
          {tableNumber && <Text style={styles.table}>Table {tableNumber}</Text>}
          <Text style={styles.batchNum}>Batch #{batch.sequence}</Text>
        </View>
      </View>

      <View style={styles.items}>
        {batch.items.map((item) => (
          <View key={item.id} style={styles.itemRow}>
            <Text style={styles.itemName} numberOfLines={2}>{item.name}</Text>
            <Text style={styles.itemQty}>×{item.quantity}</Text>
          </View>
        ))}
      </View>

      {nextStatuses.length > 0 && (
        <View style={styles.actions}>
          {nextStatuses.map((to, i) => (
            <TouchableOpacity
              key={to}
              activeOpacity={0.75}
              disabled={loading}
              onPress={() => onAdvance(to)}
              style={[styles.btn, i === 0 ? styles.btnPrimary : styles.btnSecondary]}
            >
              {loading && i === 0
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={[styles.btnLabel, i > 0 && styles.btnLabelSecondary]}>
                    {NEXT_LABEL[`${batch.status}→${to}`] ?? to}
                  </Text>
              }
            </TouchableOpacity>
          ))}
          {onCancel && batch.status !== 'ready' && batch.status !== 'delivered' && (
            <TouchableOpacity
              activeOpacity={0.75}
              disabled={loading}
              onPress={onCancel}
              style={[styles.btn, styles.btnCancel]}
            >
              <Text style={styles.btnLabelCancel}>Cancel</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 14, borderBottomWidth: 1, borderBottomColor: '#f3f4f6',
  },
  headerRight: { alignItems: 'flex-end' },
  table:       { fontSize: 15, fontWeight: '700', color: '#111827' },
  batchNum:    { fontSize: 12, color: '#6b7280', marginTop: 2 },
  items:       { padding: 14, gap: 6 },
  itemRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
  },
  itemName: { fontSize: 15, fontWeight: '500', color: '#111827', flex: 1, paddingRight: 8 },
  itemQty:  { fontSize: 16, fontWeight: '700', color: '#374151' },
  actions:  { flexDirection: 'row', padding: 12, gap: 10 },
  btn: {
    flex: 1, height: 48, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  btnPrimary:         { backgroundColor: '#111827' },
  btnSecondary:       { backgroundColor: '#f3f4f6' },
  btnCancel:          { backgroundColor: '#fee2e2' },
  btnLabel:           { fontSize: 14, fontWeight: '700', color: '#ffffff' },
  btnLabelSecondary:  { color: '#374151' },
  btnLabelCancel:     { fontSize: 14, fontWeight: '700', color: '#b91c1c' },
});
