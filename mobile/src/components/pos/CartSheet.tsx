import React from 'react';
import {
  FlatList,
  Modal,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { CartItem, Order } from '@/src/lib/types';
import { Button } from '@/src/components/ui/Button';

interface Props {
  visible: boolean;
  onClose: () => void;
  cart: CartItem[];
  activeOrder: Order | null;
  currency: string;
  subtotal: number;
  tax: number;
  total: number;
  taxInclusive: boolean;
  isPlacing: boolean;
  isAddingItems: boolean;
  onUpdateQty: (menuItemId: string, delta: number) => void;
  onRemoveFromCart: (menuItemId: string) => void;
  onClear: () => void;
  onSendToKitchen: () => Promise<void>;
  onSendNextBatch: () => Promise<void>;
}

export function CartSheet({
  visible, onClose, cart, activeOrder, currency, subtotal, tax, total, taxInclusive,
  isPlacing, isAddingItems, onUpdateQty, onRemoveFromCart, onClear,
  onSendToKitchen, onSendNextBatch,
}: Props) {
  const isPaid    = activeOrder?.paymentStatus === 'paid';
  const batchNum  = (activeOrder?.batches?.length ?? 0) + 1;
  const hasCart   = cart.length > 0;

  const handleSend = async () => {
    if (activeOrder) await onSendNextBatch();
    else await onSendToKitchen();
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>
            {activeOrder ? `Table ${activeOrder.tableNumber} — Batch #${batchNum}` : 'New Order'}
          </Text>
          <TouchableOpacity onPress={onClose} hitSlop={12}>
            <Text style={styles.close}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* Active order items (already sent) */}
        {activeOrder && activeOrder.items.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>SENT TO KITCHEN</Text>
            {activeOrder.items.map((item) => (
              <View key={item.id} style={styles.sentItem}>
                <Text style={styles.sentName} numberOfLines={1}>{item.name}</Text>
                <Text style={styles.sentQty}>×{item.quantity}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Staged cart items */}
        {hasCart && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>STAGED — NOT SENT</Text>
            <FlatList
              data={cart}
              keyExtractor={(c) => c.menuItemId}
              scrollEnabled={false}
              renderItem={({ item }) => (
                <View style={styles.cartRow}>
                  <Text style={styles.cartName} numberOfLines={1}>{item.name}</Text>
                  <View style={styles.qtyRow}>
                    <TouchableOpacity
                      onPress={() => onUpdateQty(item.menuItemId, -1)}
                      style={styles.qtyBtn}
                    >
                      <Text style={styles.qtyBtnText}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.qtyVal}>{item.quantity}</Text>
                    <TouchableOpacity
                      onPress={() => onUpdateQty(item.menuItemId, 1)}
                      style={styles.qtyBtn}
                    >
                      <Text style={styles.qtyBtnText}>+</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => onRemoveFromCart(item.menuItemId)}
                      style={styles.removeBtn}
                    >
                      <Text style={styles.removeBtnText}>×</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            />
          </View>
        )}

        {!hasCart && !activeOrder && (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Cart is empty. Add items from the menu.</Text>
          </View>
        )}

        {/* Totals (only for new orders, not batch adds) */}
        {!activeOrder && hasCart && (
          <View style={styles.totals}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Subtotal</Text>
              <Text style={styles.totalValue}>{currency}{subtotal.toFixed(2)}</Text>
            </View>
            {!taxInclusive && (
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Tax</Text>
                <Text style={styles.totalValue}>{currency}{tax.toFixed(2)}</Text>
              </View>
            )}
            <View style={[styles.totalRow, styles.totalRowFinal]}>
              <Text style={styles.totalFinalLabel}>Total</Text>
              <Text style={styles.totalFinalValue}>{currency}{total.toFixed(2)}</Text>
            </View>
          </View>
        )}

        {/* Actions */}
        {!isPaid && hasCart && (
          <View style={styles.actions}>
            <Button
              label="Clear"
              variant="secondary"
              style={styles.clearBtn}
              onPress={onClear}
            />
            <Button
              label={activeOrder ? `Send Batch #${batchNum}` : 'Send to Kitchen'}
              loading={isPlacing || isAddingItems}
              style={styles.sendBtn}
              onPress={handleSend}
            />
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root:          { flex: 1, backgroundColor: '#ffffff' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 16,
    borderBottomWidth: 1, borderBottomColor: '#f3f4f6',
  },
  title:  { fontSize: 17, fontWeight: '700', color: '#111827', flex: 1 },
  close:  { fontSize: 20, color: '#6b7280', paddingLeft: 12 },
  section: { paddingHorizontal: 20, paddingTop: 16 },
  sectionLabel: {
    fontSize: 10, fontWeight: '700', color: '#9ca3af',
    letterSpacing: 0.8, marginBottom: 8,
  },
  sentItem:  { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  sentName:  { fontSize: 14, color: '#6b7280', flex: 1 },
  sentQty:   { fontSize: 14, color: '#6b7280' },
  cartRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f9fafb',
  },
  cartName:    { fontSize: 14, fontWeight: '500', color: '#111827', flex: 1 },
  qtyRow:      { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: {
    width: 32, height: 32, borderRadius: 8, backgroundColor: '#f3f4f6',
    alignItems: 'center', justifyContent: 'center',
  },
  qtyBtnText:  { fontSize: 18, color: '#374151', lineHeight: 22 },
  qtyVal:      { fontSize: 15, fontWeight: '600', minWidth: 20, textAlign: 'center', color: '#111827' },
  removeBtn: {
    width: 28, height: 28, borderRadius: 6, backgroundColor: '#fee2e2',
    alignItems: 'center', justifyContent: 'center',
  },
  removeBtnText: { fontSize: 14, color: '#dc2626', fontWeight: '700' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyText: { color: '#9ca3af', fontSize: 14, textAlign: 'center' },
  totals: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#f3f4f6', marginTop: 12 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  totalRowFinal: { borderTopWidth: 1, borderTopColor: '#e5e7eb', paddingTop: 8, marginTop: 4 },
  totalLabel:      { fontSize: 14, color: '#6b7280' },
  totalValue:      { fontSize: 14, color: '#374151' },
  totalFinalLabel: { fontSize: 16, fontWeight: '700', color: '#111827' },
  totalFinalValue: { fontSize: 16, fontWeight: '700', color: '#111827' },
  actions: {
    flexDirection: 'row', gap: 10, padding: 20,
    borderTopWidth: 1, borderTopColor: '#f3f4f6',
  },
  clearBtn: { flex: 1 },
  sendBtn:  { flex: 2 },
});
