import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { formatDistanceToNow } from 'date-fns';
import type { OrderBatch, BatchStatus } from '@/src/lib/types';
import { BATCH_TRANSITIONS } from '@/src/lib/types';

const NEXT_LABEL: Record<string, string> = {
  'placed→preparing':    'Confirm',
  'confirmed→preparing': 'Start Cooking',
  'preparing→ready':     'Mark Ready',
};

const RING: Record<BatchStatus, { border: string; header: string }> = {
  placed:    { border: '#f59e0b', header: '#fffbeb' },
  confirmed: { border: '#3b82f6', header: '#eff6ff' },
  preparing: { border: '#f97316', header: '#fff7ed' },
  ready:     { border: '#22c55e', header: '#f0fdf4' },
  delivered: { border: '#d1d5db', header: '#f9fafb' },
  cancelled: { border: '#ef4444', header: '#fef2f2' },
};

const STATUS_LABEL: Record<BatchStatus, string> = {
  placed: 'NEW', confirmed: 'SENT', preparing: 'COOKING',
  ready: 'READY', delivered: 'DELIVERED', cancelled: 'CANCELLED',
};

interface Props {
  batch: OrderBatch & { tableNumber?: string; orderId: string };
  onAdvance: (to: BatchStatus) => void;
  onCancel?: () => void;
  loading: boolean;
}

export function BatchCard({ batch, onAdvance, onCancel, loading }: Props) {
  const next = BATCH_TRANSITIONS[batch.status] ?? [];
  const ring = RING[batch.status];
  const isUrgent = batch.status === 'placed';

  return (
    <View style={[styles.card, { borderColor: ring.border, borderWidth: isUrgent ? 2.5 : 1 }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: ring.header }]}>
        <View style={styles.headerLeft}>
          <Text style={[styles.statusBadge, { color: ring.border }]}>
            {STATUS_LABEL[batch.status]}
          </Text>
          <Text style={styles.batchNum}>Batch #{batch.sequence}</Text>
        </View>
        <View style={styles.headerRight}>
          {batch.tableNumber && (
            <Text style={styles.table}>Table {batch.tableNumber}</Text>
          )}
          <Text style={styles.age}>
            {formatDistanceToNow(new Date(batch.createdAt), { addSuffix: true })}
          </Text>
        </View>
      </View>

      {/* Items — large and readable for kitchen distance */}
      <View style={styles.items}>
        {batch.items.length === 0
          ? <Text style={styles.noItems}>No items</Text>
          : batch.items.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.itemQty}>×{item.quantity}</Text>
            </View>
          ))
        }
      </View>

      {/* Actions */}
      {next.length > 0 && (
        <View style={styles.actions}>
          {/* Primary action — full-width for the first (most important) transition */}
          <TouchableOpacity
            activeOpacity={0.75}
            disabled={loading}
            onPress={() => onAdvance(next[0])}
            style={[
              styles.primaryBtn,
              batch.status === 'ready' && styles.primaryBtnGreen,
            ]}
          >
            {loading
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.primaryBtnText}>
                  {NEXT_LABEL[`${batch.status}→${next[0]}`] ?? next[0]}
                </Text>
            }
          </TouchableOpacity>

          {/* Secondary actions (rarer paths like "jump to preparing") */}
          {next.slice(1).map((to) => (
            <TouchableOpacity
              key={to}
              activeOpacity={0.75}
              disabled={loading}
              onPress={() => onAdvance(to)}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryBtnText}>
                {NEXT_LABEL[`${batch.status}→${to}`] ?? to}
              </Text>
            </TouchableOpacity>
          ))}
          {onCancel && batch.status !== 'ready' && batch.status !== 'delivered' && (
            <TouchableOpacity
              activeOpacity={0.75}
              disabled={loading}
              onPress={onCancel}
              style={styles.cancelBtn}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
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
    borderRadius: 16,
    overflow: 'hidden',
    flex: 1,
  },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: '#f3f4f6',
  },
  headerLeft:   { gap: 3 },
  headerRight:  { alignItems: 'flex-end', gap: 3 },
  statusBadge:  { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  batchNum:     { fontSize: 14, fontWeight: '600', color: '#374151' },
  table:        { fontSize: 18, fontWeight: '800', color: '#111827' },
  age:          { fontSize: 11, color: '#9ca3af' },
  items:        { padding: 16, gap: 8 },
  noItems:      { fontSize: 14, color: '#9ca3af', fontStyle: 'italic' },
  itemRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline',
  },
  itemName:     { fontSize: 17, fontWeight: '600', color: '#111827', flex: 1, paddingRight: 8 },
  itemQty:      { fontSize: 20, fontWeight: '800', color: '#374151' },
  actions:      { padding: 12, gap: 8 },
  primaryBtn: {
    height: 56, borderRadius: 12, backgroundColor: '#111827',
    alignItems: 'center', justifyContent: 'center',
  },
  primaryBtnGreen: { backgroundColor: '#16a34a' },
  primaryBtnText:  { fontSize: 16, fontWeight: '700', color: '#ffffff' },
  secondaryBtn: {
    height: 44, borderRadius: 10, backgroundColor: '#f3f4f6',
    alignItems: 'center', justifyContent: 'center',
  },
  secondaryBtnText: { fontSize: 14, fontWeight: '600', color: '#374151' },
  cancelBtn: {
    height: 44, borderRadius: 10, backgroundColor: '#fee2e2',
    alignItems: 'center', justifyContent: 'center',
  },
  cancelBtnText: { fontSize: 14, fontWeight: '700', color: '#b91c1c' },
});
