import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { OrderStatus, BatchStatus } from '@/src/lib/types';

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  placed:    { bg: '#fef3c7', text: '#92400e' },
  pending:   { bg: '#fef3c7', text: '#92400e' },
  confirmed: { bg: '#dbeafe', text: '#1e40af' },
  preparing: { bg: '#ffedd5', text: '#9a3412' },
  ready:     { bg: '#dcfce7', text: '#14532d' },
  delivered: { bg: '#f3f4f6', text: '#6b7280' },
  cancelled: { bg: '#fee2e2', text: '#991b1b' },
  unpaid:    { bg: '#fee2e2', text: '#991b1b' },
  paid:      { bg: '#dcfce7', text: '#14532d' },
  refunded:  { bg: '#f3e8ff', text: '#6b21a8' },
};

const STATUS_LABEL: Record<string, string> = {
  placed: 'NEW', pending: 'PENDING', confirmed: 'SENT',
  preparing: 'COOKING', ready: 'READY', delivered: 'DONE',
  cancelled: 'CANCELLED', unpaid: 'UNPAID', paid: 'PAID',
};

interface Props {
  status: OrderStatus | BatchStatus | 'unpaid' | 'paid' | 'refunded';
}

export function StatusBadge({ status }: Props) {
  const c = STATUS_COLORS[status] ?? { bg: '#f3f4f6', text: '#374151' };
  const label = STATUS_LABEL[status] ?? status.toUpperCase();
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text style={[styles.text, { color: c.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});
