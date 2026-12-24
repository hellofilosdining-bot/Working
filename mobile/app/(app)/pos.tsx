import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useRestaurantContext } from '@/src/context/RestaurantContext';
import { useMenuItems } from '@/src/hooks/useMenu';
import { useOrdersByTable, useCreateOrder, useAddOrderItems } from '@/src/hooks/useOrders';
import { useTables } from '@/src/hooks/useTables';
import { useOrders } from '@/src/hooks/useOrders';
import { CategoryBar } from '@/src/components/pos/CategoryBar';
import { MenuGrid } from '@/src/components/pos/MenuGrid';
import { TableGrid } from '@/src/components/pos/TableGrid';
import { CartSheet } from '@/src/components/pos/CartSheet';
import { FullScreenSpinner } from '@/src/components/ui/Spinner';
import { saveCart, loadCart, clearCart, saveActiveTable } from '@/src/lib/storage';
import { ApiResponseError } from '@/src/lib/api';
import type { CartItem, MenuItem, Order, OrderStatus } from '@/src/lib/types';
import { generateUUID } from '@/src/lib/uuid';

const ACTIVE_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'ready', 'delivered'];

export default function POSScreen() {
  const { restaurantId } = useRestaurantContext();
  const params = useLocalSearchParams<{ table?: string }>();

  // ── Table state ──────────────────────────────────────────────────────────────
  const [confirmedTable, setConfirmedTable] = useState(params.table ?? '');
  const [showTables,     setShowTables]     = useState(!params.table);

  // ── Cart state ───────────────────────────────────────────────────────────────
  const [cart,         setCart]         = useState<CartItem[]>([]);
  const [cartOpen,     setCartOpen]     = useState(false);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const idemKeyRef = useRef(generateUUID());

  // ── Data hooks ───────────────────────────────────────────────────────────────
  const { data: menuItems = [],    isLoading: menuLoading    } = useMenuItems(restaurantId);
  const { data: tablesData = [] }                               = useTables(restaurantId);
  const { data: allOrdersData }                                 = useOrders(restaurantId, { paymentStatus: 'unpaid', limit: 200 });
  const { data: tableOrders }                                   = useOrdersByTable(restaurantId, confirmedTable);

  const createOrder     = useCreateOrder(restaurantId);
  const addOrderItems   = useAddOrderItems(restaurantId);

  // ── Active order for current table ───────────────────────────────────────────
  const activeOrder: Order | null = useMemo(() => {
    if (!confirmedTable || !tableOrders) return null;
    return tableOrders.orders.find((o) => ACTIVE_STATUSES.includes(o.status)) ?? null;
  }, [confirmedTable, tableOrders]);

  // ── Restore cart from storage on table select ─────────────────────────────
  useEffect(() => {
    if (!confirmedTable) return;
    loadCart(confirmedTable).then((saved) => {
      if (saved && saved.items.length > 0) {
        setCart(saved.items);
        idemKeyRef.current = saved.idemKey;
      }
    });
  }, [confirmedTable]);

  // ── Persist cart on every change ─────────────────────────────────────────────
  useEffect(() => {
    if (!confirmedTable) return;
    if (cart.length === 0) { clearCart(confirmedTable); return; }
    saveCart({ tableNumber: confirmedTable, items: cart, idemKey: idemKeyRef.current, savedAt: Date.now() });
  }, [cart, confirmedTable]);

  // ── Menu derived ──────────────────────────────────────────────────────────────
  const allItems = useMemo(
    () => menuItems.filter((m) => !m.isDeleted),
    [menuItems]
  );

  const categories = useMemo(() => {
    const seen = new Set<string>();
    return allItems.map((m) => m.category).filter((c): c is string => !!c && !seen.has(c) && !!seen.add(c));
  }, [allItems]);

  const filteredItems = useMemo(
    () => activeCategory ? allItems.filter((m) => m.category === activeCategory) : allItems,
    [allItems, activeCategory]
  );

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    if (activeOrder) for (const item of activeOrder.items) map.set(item.menuItemId, item.quantity);
    for (const item of cart) map.set(item.menuItemId, (map.get(item.menuItemId) ?? 0) + item.quantity);
    return map;
  }, [activeOrder, cart]);

  const stagedQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) map.set(item.menuItemId, item.quantity);
    return map;
  }, [cart]);

  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);

  // ── Cart operations ───────────────────────────────────────────────────────────
  const addToCart = useCallback((item: MenuItem) => {
    if (!item.isAvailable || !confirmedTable) return;
    const currentQuantity = cart.find((cartItem) => cartItem.menuItemId === item.id)?.quantity ?? 0;
    if (item.availableServings != null && currentQuantity >= item.availableServings) {
      Alert.alert(
        'Insufficient stock',
        item.availableServings === 0
          ? `${item.name} is out of stock.`
          : `Only ${item.availableServings} serving${item.availableServings === 1 ? '' : 's'} available.`,
      );
      return;
    }
    setCart((prev) => {
      const hit = prev.find((c) => c.menuItemId === item.id);
      if (hit) return prev.map((c) => c.menuItemId === item.id ? { ...c, quantity: c.quantity + 1 } : c);
      return [...prev, { menuItemId: item.id, name: item.name, price: item.price, tag: item.tag, quantity: 1 }];
    });
  }, [cart, confirmedTable]);

  const updateQty = useCallback((menuItemId: string, delta: number) => {
    const item = menuItems.find((menuItem) => menuItem.id === menuItemId);
    const currentQuantity = cart.find((cartItem) => cartItem.menuItemId === menuItemId)?.quantity ?? 0;
    if (delta > 0 && item?.availableServings != null && currentQuantity + delta > item.availableServings) {
      Alert.alert(
        'Insufficient stock',
        `Only ${item.availableServings} serving${item.availableServings === 1 ? '' : 's'} of ${item.name} available.`,
      );
      return;
    }
    setCart((prev) => prev.map((c) => c.menuItemId === menuItemId ? { ...c, quantity: c.quantity + delta } : c).filter((c) => c.quantity > 0));
  }, [cart, menuItems]);

  const removeFromCart = useCallback((menuItemId: string) => {
    setCart((prev) => prev.filter((c) => c.menuItemId !== menuItemId));
  }, []);

  const clearCurrentCart = useCallback(() => {
    setCart([]);
    idemKeyRef.current = generateUUID();
    if (confirmedTable) clearCart(confirmedTable);
  }, [confirmedTable]);

  // ── Table selection ───────────────────────────────────────────────────────────
  const selectTable = useCallback((name: string) => {
    if (cart.length > 0 && name !== confirmedTable) {
      Alert.alert(
        'Unfinished Cart',
        `You have ${cart.length} staged item(s) for Table ${confirmedTable}. Switch anyway?`,
        [
          { text: 'Keep Table', style: 'cancel' },
          { text: 'Switch', style: 'destructive', onPress: () => commitTable(name) },
        ]
      );
      return;
    }
    commitTable(name);
  }, [cart.length, confirmedTable]);

  const commitTable = (name: string) => {
    clearCurrentCart();
    setConfirmedTable(name);
    setActiveCategory(null);
    setShowTables(false);
    saveActiveTable(name);
  };

  // ── Send order ────────────────────────────────────────────────────────────────
  const handleSendToKitchen = async () => {
    if (!cart.length || !confirmedTable || activeOrder) return;
    try {
      await createOrder.mutateAsync({
        tableNumber: confirmedTable,
        items: cart.map((c) => ({ menuItemId: c.menuItemId, quantity: c.quantity })),
        allowMissingRecipes: true,
        idempotencyKey: idemKeyRef.current,
      });
      clearCurrentCart();
    } catch (err: any) {
      Alert.alert('Failed', err instanceof ApiResponseError ? err.message : 'Could not place order.');
    }
  };

  const handleSendNextBatch = async () => {
    if (!cart.length || !activeOrder) return;
    try {
      await addOrderItems.mutateAsync({
        orderId: activeOrder.id,
        items: cart.map((c) => ({ menuItemId: c.menuItemId, quantity: c.quantity })),
        allowMissingRecipes: true,
      });
      clearCurrentCart();
    } catch (err: any) {
      Alert.alert('Failed', err instanceof ApiResponseError ? err.message : 'Could not add items.');
    }
  };

  // Totals
  const taxRate   = 0.05;
  const subtotal  = cart.reduce((s, c) => s + parseFloat(c.price) * c.quantity, 0);
  const tax       = subtotal * taxRate;
  const total     = subtotal + tax;

  if (menuLoading) return <FullScreenSpinner />;

  if (showTables) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.tableHeader}>
          <Text style={styles.tableTitle}>Select a Table</Text>
        </View>
        <TableGrid
          tables={tablesData}
          activeOrders={(allOrdersData?.orders ?? []).filter((o) => o.status !== 'cancelled')}
          selectedTable=""
          onSelect={selectTable}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => setShowTables(true)} style={styles.tableChip}>
          <Text style={styles.tableChipText}>Table {confirmedTable}</Text>
          <Text style={styles.tableChipCaret}> ▾</Text>
        </TouchableOpacity>

        {/* Cart button */}
        <TouchableOpacity
          onPress={() => setCartOpen(true)}
          style={[styles.cartBtn, cartCount > 0 && styles.cartBtnActive]}
        >
          <Text style={[styles.cartBtnText, cartCount > 0 && styles.cartBtnTextActive]}>
            🛒{cartCount > 0 ? ` ${cartCount}` : ''}
          </Text>
        </TouchableOpacity>
      </View>

      <CategoryBar
        categories={categories}
        active={activeCategory}
        onSelect={setActiveCategory}
        disabled={!confirmedTable}
      />

      <MenuGrid
        items={filteredItems}
        cartQtyMap={cartQtyMap}
        stagedQtyMap={stagedQtyMap}
        onAdd={addToCart}
      />

      <CartSheet
        visible={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        activeOrder={activeOrder}
        currency="₹"
        subtotal={subtotal}
        tax={tax}
        total={total}
        taxInclusive={false}
        isPlacing={createOrder.isPending}
        isAddingItems={addOrderItems.isPending}
        onUpdateQty={updateQty}
        onRemoveFromCart={removeFromCart}
        onClear={clearCurrentCart}
        onSendToKitchen={handleSendToKitchen}
        onSendNextBatch={handleSendNextBatch}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:      { flex: 1, backgroundColor: '#f9fafb' },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 14, paddingVertical: 10,
    backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#f3f4f6',
  },
  tableChip: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#eff6ff', borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 7,
  },
  tableChipText:  { fontSize: 15, fontWeight: '700', color: '#1d4ed8' },
  tableChipCaret: { fontSize: 13, color: '#3b82f6' },
  cartBtn: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10,
    backgroundColor: '#f3f4f6',
  },
  cartBtnActive:    { backgroundColor: '#2563eb' },
  cartBtnText:      { fontSize: 15, fontWeight: '600', color: '#374151' },
  cartBtnTextActive:{ color: '#ffffff' },
  tableHeader: {
    backgroundColor: '#ffffff', paddingHorizontal: 20, paddingVertical: 16,
    borderBottomWidth: 1, borderBottomColor: '#f3f4f6',
  },
  tableTitle: { fontSize: 18, fontWeight: '700', color: '#111827' },
});
