import React from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { Table, Order } from '@/src/lib/types';

interface Props {
  tables: Table[];
  activeOrders: Order[];
  selectedTable: string;
  onSelect: (name: string) => void;
}

export function TableGrid({ tables, activeOrders, selectedTable, onSelect }: Props) {
  const occupiedSet = new Set(
    activeOrders
      .filter((o) => !['cancelled', 'delivered'].includes(o.status))
      .map((o) => o.tableNumber)
  );

  const active = tables.filter((t) => t.isActive);

  return (
    <FlatList
      data={active}
      keyExtractor={(t) => t.id}
      numColumns={3}
      contentContainerStyle={styles.container}
      columnWrapperStyle={styles.row}
      renderItem={({ item }) => {
        const occupied = occupiedSet.has(item.name);
        const selected = selectedTable === item.name;
        return (
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => onSelect(item.name)}
            style={[
              styles.cell,
              selected  && styles.cellSelected,
              occupied  && !selected && styles.cellOccupied,
            ]}
          >
            <Text style={[styles.name, selected && styles.nameSelected]}>
              {item.name}
            </Text>
            <Text style={[styles.sub, selected && styles.subSelected]}>
              {occupied ? 'Occupied' : 'Open'}
            </Text>
          </TouchableOpacity>
        );
      }}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No tables configured by owner.</Text>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  container: { padding: 12 },
  row:       { justifyContent: 'flex-start', gap: 10, marginBottom: 10 },
  cell: {
    flex: 1,
    minHeight: 72,
    maxWidth: '31%',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  cellSelected: {
    borderColor: '#2563eb',
    backgroundColor: '#eff6ff',
  },
  cellOccupied: {
    borderColor: '#f59e0b',
    backgroundColor: '#fffbeb',
  },
  name:         { fontSize: 17, fontWeight: '700', color: '#111827' },
  nameSelected: { color: '#1d4ed8' },
  sub:          { fontSize: 11, color: '#9ca3af', marginTop: 2 },
  subSelected:  { color: '#3b82f6' },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  emptyText: { color: '#9ca3af', fontSize: 14 },
});
