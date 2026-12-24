'use client';
import { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { toast } from 'sonner';
import Link from 'next/link';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useMenuCategories, useMenuItems } from '@/hooks/useMenu';
import {
  useOrdersByTable,
  useCreateOrder,
  useAddOrderItems,
  useRemoveOrderItem,
  useUpdateOrderItemQty,
  useTakeawayOrders,
} from '@/hooks/useOrders';
import { useRestaurant } from '@/hooks/useRestaurant';
import { ApiResponseError } from '@/lib/api';
import { generateUUID } from '@/lib/uuid';
import type { MenuItem, FoodTag, Order, OrderStatus, OrderType } from '@/lib/types';
import { TableSelector } from '@/components/pos/TableSelector';
import { CategorySidebar } from '@/components/pos/CategorySidebar';
import { MenuGrid } from '@/components/pos/MenuGrid';
import { OrderPanel } from '@/components/pos/OrderPanel';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { PageSpinner } from '@/components/ui/Spinner';

// delivered is included — table stays open until the order is PAID
const ACTIVE_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'ready', 'delivered'];
const RECENT_KEY = 'ros_pos_recent_tables';

export interface CartItem {
  menuItemId: string;
  name: string;
  price: string;
  tag: FoodTag;
  quantity: number;
}

// ── Order mode selector ───────────────────────────────────────────────────────

function OrderModeSelector({ onSelect }: { onSelect: (mode: OrderType) => void }) {
  return (
    <div className="flex h-full items-center justify-center bg-gray-50">
      <div className="w-full max-w-sm space-y-4 px-6">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-gray-900">New Order</h1>
          <p className="mt-1 text-sm text-gray-500">Select order type to continue</p>
        </div>
        <button
          onClick={() => onSelect('DINE_IN')}
          className="w-full flex items-center gap-4 rounded-2xl border-2 border-gray-200 bg-white px-6 py-5 shadow-sm hover:border-blue-500 hover:shadow-md transition-all text-left"
        >
          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-blue-50">
            <svg className="h-6 w-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
          </div>
          <div>
            <p className="text-base font-bold text-gray-900">Dine-in</p>
            <p className="text-sm text-gray-500">Customer seated at a table</p>
          </div>
        </button>
        <button
          onClick={() => onSelect('TAKEAWAY')}
          className="w-full flex items-center gap-4 rounded-2xl border-2 border-gray-200 bg-white px-6 py-5 shadow-sm hover:border-orange-500 hover:shadow-md transition-all text-left"
        >
          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-orange-50">
            <svg className="h-6 w-6 text-orange-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
            </svg>
          </div>
          <div>
            <p className="text-base font-bold text-gray-900">Takeaway</p>
            <p className="text-sm text-gray-500">Order to go, no table needed</p>
          </div>
        </button>
      </div>
    </div>
  );
}

// IDs of items that are mandatory on every takeaway order (min qty = 1).
// Carry Bag and Food Box are always pre-added and cannot be zeroed out.
const TAKEAWAY_REQUIRED_IDS = new Set([
  'd9aabcf2-8ca4-4dda-b1f3-0ad9118dbf3b', // Carry Bag
  '80d624a7-56ec-454b-b074-876a82e66e50', // Food Box
]);

function loadRecent(): string[] {
  if (typeof window === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]'); }
  catch { return []; }
}

export default function POSPage() {
  const { restaurantId } = useRestaurantContext();
  const { data: restaurant } = useRestaurant(restaurantId);
  const { data: menuItems = [], isLoading: menuLoading } = useMenuItems(restaurantId, 15_000);
  const { data: menuCategories = [] } = useMenuCategories(restaurantId, 15_000);
  const createOrder        = useCreateOrder(restaurantId);
  const addOrderItems      = useAddOrderItems(restaurantId);
  const removeOrderItem    = useRemoveOrderItem(restaurantId);
  const updateOrderItemQty = useUpdateOrderItemQty(restaurantId);

  // ── Order mode ───────────────────────────────────────────────────────────────
  const [orderMode, setOrderMode] = useState<OrderType | null>(null);

  // Build the default takeaway cart items from the live menu once it loads.
  // We store the full CartItem shape so we never reference stale prices/names.
  const takeawayDefaults = useMemo<CartItem[]>(() => {
    return [...TAKEAWAY_REQUIRED_IDS]
      .map((id) => {
        const m = menuItems.find((item) => item.id === id);
        if (!m) return null;
        return { menuItemId: m.id, name: m.name, price: m.price, tag: m.tag, quantity: 1 };
      })
      .filter((x): x is CartItem => x !== null);
  }, [menuItems]);

  const handleSelectMode = useCallback((mode: OrderType) => {
    setOrderMode(mode);
    if (mode === 'TAKEAWAY') {
      // Pre-seed cart with 1× Carry Bag + 1× Food Box
      setCart(takeawayDefaults);
      idemKeyRef.current = generateUUID();
    }
  }, [takeawayDefaults]);

  // ── Takeaway customer details ────────────────────────────────────────────────
  const [customerName, setCustomerName]   = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // ── Mobile tab ────────────────────────────────────────────────────────────────
  const [mobileTab, setMobileTab] = useState<'menu' | 'order'>('menu');

  // ── Table ────────────────────────────────────────────────────────────────────
  const [confirmedTable, setConfirmedTable] = useState('');
  const [pendingSwitch,  setPendingSwitch]  = useState<string | null>(null);
  const [recentTables,   setRecentTables]   = useState<string[]>([]);

  // ── Cart — always local staging, never auto-sent ──────────────────────────────
  const [cart, setCart] = useState<CartItem[]>([]);
  const idemKeyRef    = useRef(generateUUID());
  const addIdemKeyRef = useRef(generateUUID());

  // ── Active order ─────────────────────────────────────────────────────────────
  const { data: tableOrders, isLoading: tableOrdersLoading } =
    useOrdersByTable(restaurantId, confirmedTable);

  // ── Active takeaway orders ────────────────────────────────────────────────────
  const { data: takeawayData } = useTakeawayOrders(restaurantId);

  const activeOrder: Order | null = useMemo(() => {
    if (!confirmedTable || !tableOrders) return null;
    return tableOrders.orders.find((o) => ACTIVE_STATUSES.includes(o.status)) ?? null;
  }, [confirmedTable, tableOrders]);

  // Hydration-safe: load recent tables from localStorage after mount only
  useEffect(() => {
    setRecentTables(loadRecent());
  }, []);

  // ── Menu category filter ─────────────────────────────────────────────────────
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  // ── Menu derived ──────────────────────────────────────────────────────────────
  const allItems = useMemo(
    () => menuItems.filter((m) => !(m as MenuItem & { isDeleted?: boolean }).isDeleted),
    [menuItems],
  );

  const categoriesInMenu = useMemo(() => {
    const present = new Set(
      allItems.map((m) => m.category).filter((category): category is string => Boolean(category)),
    );
    const categoryOrder = new Map(menuCategories.map((category, index) => [
      category.name,
      category.sortOrder ?? index,
    ]));
    return [...present].sort((a, b) =>
      (categoryOrder.get(a) ?? Number.MAX_SAFE_INTEGER) -
        (categoryOrder.get(b) ?? Number.MAX_SAFE_INTEGER) ||
      a.localeCompare(b),
    );
  }, [allItems, menuCategories]);

  const filteredItems = useMemo(
    () => (activeCategory ? allItems.filter((m) => m.category === activeCategory) : allItems),
    [allItems, activeCategory],
  );

  // Badge shows order quantity + pending cart quantity combined
  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    if (activeOrder) {
      for (const item of activeOrder.items) map.set(item.menuItemId, item.quantity);
    }
    for (const item of cart) {
      map.set(item.menuItemId, (map.get(item.menuItemId) ?? 0) + item.quantity);
    }
    return map;
  }, [activeOrder, cart]);

  const stagedQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) map.set(item.menuItemId, item.quantity);
    return map;
  }, [cart]);

  // ── Cart operations ───────────────────────────────────────────────────────────
  const addToCart = useCallback((item: MenuItem) => {
    if (!item.isAvailable || (orderMode === 'DINE_IN' && !confirmedTable)) return;
    const currentQuantity = cart.find((cartItem) => cartItem.menuItemId === item.id)?.quantity ?? 0;
    if (item.availableServings != null && currentQuantity >= item.availableServings) {
      toast.error(item.availableServings === 0
        ? `${item.name} is out of stock`
        : `Only ${item.availableServings} serving${item.availableServings === 1 ? '' : 's'} available`);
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
      toast.error(`Only ${item.availableServings} serving${item.availableServings === 1 ? '' : 's'} of ${item.name} available`);
      return;
    }
    // Takeaway required items cannot go below 1
    if (orderMode === 'TAKEAWAY' && TAKEAWAY_REQUIRED_IDS.has(menuItemId) && currentQuantity + delta < 1) {
      toast.error('Carry Bag and Food Box cannot be less than 1 for takeaway orders');
      return;
    }
    setCart((prev) =>
      prev.map((c) => c.menuItemId === menuItemId ? { ...c, quantity: c.quantity + delta } : c)
          .filter((c) => c.quantity > 0),
    );
  }, [cart, menuItems, orderMode]);

  const removeFromCart = useCallback((menuItemId: string) => {
    // Takeaway required items cannot be removed (minimum 1)
    if (orderMode === 'TAKEAWAY' && TAKEAWAY_REQUIRED_IDS.has(menuItemId)) {
      toast.error('Carry Bag and Food Box are required for takeaway orders');
      return;
    }
    setCart((prev) => prev.filter((c) => c.menuItemId !== menuItemId));
  }, [orderMode]);

  const clearCart = useCallback(() => {
    // In takeaway mode, reset to defaults rather than empty so required
    // items are always present.
    setCart(orderMode === 'TAKEAWAY' ? takeawayDefaults : []);
    idemKeyRef.current = generateUUID();
  }, [orderMode, takeawayDefaults]);

  // ── Table switching ───────────────────────────────────────────────────────────
  const commitTable = useCallback((tableNum: string) => {
    setCart([]);
    idemKeyRef.current = generateUUID();
    setConfirmedTable(tableNum);
    setActiveCategory(null);
    setMobileTab('menu');
    setRecentTables((prev) => {
      const next = [tableNum, ...prev.filter((t) => t !== tableNum)].slice(0, 5);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const selectTable = useCallback((tableNum: string) => {
    if (!tableNum || tableNum === confirmedTable) return;
    if (cart.length > 0) { setPendingSwitch(tableNum); return; }
    commitTable(tableNum);
  }, [confirmedTable, cart.length, commitTable]);

  const confirmSwitch = () => {
    if (!pendingSwitch) return;
    commitTable(pendingSwitch);
    setPendingSwitch(null);
  };

  // ── Send to Kitchen — creates a new order from the cart ───────────────────────
  const handleSendToKitchen = async () => {
    if (!cart.length || activeOrder) return;
    if (orderMode === 'DINE_IN' && !confirmedTable) return;
    try {
      await createOrder.mutateAsync({
        tableNumber: orderMode === 'DINE_IN' ? confirmedTable : undefined,
        orderType: orderMode ?? 'DINE_IN',
        customerName: orderMode === 'TAKEAWAY' && customerName ? customerName : undefined,
        customerPhone: orderMode === 'TAKEAWAY' && customerPhone ? customerPhone : undefined,
        items: cart.map((c) => ({ menuItemId: c.menuItemId, quantity: c.quantity })),
        allowMissingRecipes: true,
        idempotencyKey: idemKeyRef.current,
      });
      toast.success(
        orderMode === 'TAKEAWAY'
          ? `Takeaway order sent to kitchen${customerName ? ` — ${customerName}` : ''}`
          : `Order sent to kitchen — Table ${confirmedTable}`,
      );
      clearCart();
      if (orderMode === 'TAKEAWAY') {
        setCustomerName('');
        setCustomerPhone('');
        // clearCart already resets to takeaway defaults
      }
    } catch (err) {
      toast.error(err instanceof ApiResponseError ? err.message : 'Failed to place order');
    }
  };

  // ── Send Next Batch — adds staged cart items to the existing order ─────────────
  const handleSendNextBatch = async () => {
    if (!cart.length || !activeOrder) return;
    try {
      await addOrderItems.mutateAsync({
        orderId: activeOrder.id,
        items: cart.map((c) => ({ menuItemId: c.menuItemId, quantity: c.quantity })),
        allowMissingRecipes: true,
      });
      toast.success(`Batch sent to kitchen — Table ${confirmedTable}`);
      setCart([]);
      addIdemKeyRef.current = generateUUID();
    } catch (err) {
      toast.error(err instanceof ApiResponseError ? err.message : 'Failed to add items');
    }
  };

  // ── Existing order item operations ────────────────────────────────────────────
  const handleRemoveOrderItem = useCallback(async (itemId: string) => {
    if (!activeOrder) return;
    try {
      await removeOrderItem.mutateAsync({ orderId: activeOrder.id, itemId });
      toast.success('Item removed');
    } catch (err) {
      toast.error(err instanceof ApiResponseError ? err.message : 'Failed to remove item');
    }
  }, [activeOrder, removeOrderItem]);

  const handleUpdateOrderItemQty = useCallback(async (itemId: string, quantity: number) => {
    if (!activeOrder) return;
    if (quantity < 1) { handleRemoveOrderItem(itemId); return; }
    try {
      await updateOrderItemQty.mutateAsync({ orderId: activeOrder.id, itemId, quantity });
    } catch (err) {
      toast.error(err instanceof ApiResponseError ? err.message : 'Failed to update quantity');
    }
  }, [activeOrder, updateOrderItemQty, handleRemoveOrderItem]);

  // ── Totals (cart mode — no active order) ──────────────────────────────────────
  const taxRate      = parseFloat(String(restaurant?.taxRate ?? '0.05'));
  const taxInclusive = restaurant?.taxInclusive ?? false;
  const currency     = '₹';
  const subtotal     = cart.reduce((s, c) => s + parseFloat(c.price) * c.quantity, 0);
  const tax          = taxInclusive ? 0 : subtotal * taxRate;
  const total        = subtotal + tax;

  if (menuLoading) return <PageSpinner />;

  // Show order type selector before anything else
  if (!orderMode) {
    return <OrderModeSelector onSelect={handleSelectMode} />;
  }

  const tabBadge = cart.reduce((s, c) => s + c.quantity, 0)
    + (activeOrder?.items.reduce((s, i) => s + i.quantity, 0) ?? 0);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">

      {/* ── Back + mode indicator bar ──────────────────────────────────────── */}
      <div className="flex flex-shrink-0 items-center gap-3 border-b border-gray-200 bg-white px-4 py-2 shadow-sm">
        <button
          onClick={() => { setOrderMode(null); setCart([]); setConfirmedTable(''); setCustomerName(''); setCustomerPhone(''); }}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-sm font-medium text-gray-500 hover:bg-gray-100 transition-colors"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-semibold ${orderMode === 'TAKEAWAY' ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>
          {orderMode === 'TAKEAWAY' ? (
            <>
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" /></svg>
              Takeaway
            </>
          ) : (
            <>
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></svg>
              Dine-in
            </>
          )}
        </span>
      </div>

      {/* ── Table selector (DINE_IN only) ──────────────────────────────────── */}
      {orderMode === 'DINE_IN' && (
        <TableSelector
          confirmedTable={confirmedTable}
          onSelect={selectTable}
        />
      )}

      {/* Mobile category pills — only shown for DINE_IN when a table is active, or always for TAKEAWAY; hidden on md+ */}
      {(orderMode === 'TAKEAWAY' || confirmedTable) && (
        <div className="flex gap-2 overflow-x-auto px-3 py-2 bg-white border-b border-gray-100 md:hidden flex-shrink-0 scrollbar-hide">
          <button
            onClick={() => setActiveCategory(null)}
            className={`flex-shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${activeCategory === null ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'}`}
          >
            All
          </button>
          {categoriesInMenu.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory((prev) => prev === cat ? null : cat)}
              className={`flex-shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${activeCategory === cat ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'}`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">

        {/* Category sidebar — desktop only */}
        <div className="hidden md:flex">
          <CategorySidebar
            categories={categoriesInMenu}
            activeCategory={activeCategory}
            onSelect={setActiveCategory}
            disabled={orderMode === 'DINE_IN' && !confirmedTable}
          />
        </div>

        {/* Menu grid — hidden on mobile when order tab is active */}
        <div className={`flex-1 overflow-y-auto bg-gray-50 p-4 ${mobileTab === 'order' ? 'hidden md:block' : ''}`}>
          {orderMode === 'DINE_IN' && !confirmedTable ? (
            <div className="flex h-full items-center justify-center">
              <div className="text-center text-gray-400 select-none">
                <svg className="mx-auto mb-3 h-12 w-12 opacity-30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                </svg>
                <p className="text-base font-medium">Select a table to begin</p>
                <p className="mt-1 text-sm">Tap a table above</p>
              </div>
            </div>
          ) : (
            <MenuGrid
              items={filteredItems}
              cartQtyMap={cartQtyMap}
              stagedQtyMap={stagedQtyMap}
              onAdd={addToCart}
            />
          )}
        </div>

        {/* Order panel — full-width on mobile when order tab active; sidebar on desktop */}
        <div className={`${mobileTab === 'menu' ? 'hidden md:flex' : 'flex'} w-full md:w-80 xl:w-96 flex-shrink-0 min-h-0 flex-col overflow-hidden`}>
          {orderMode === 'TAKEAWAY' ? (
            <TakeawayOrderPanel
              cart={cart}
              currency={currency}
              subtotal={subtotal}
              tax={tax}
              total={total}
              taxInclusive={taxInclusive}
              taxRate={taxRate}
              customerName={customerName}
              customerPhone={customerPhone}
              onCustomerNameChange={setCustomerName}
              onCustomerPhoneChange={setCustomerPhone}
              isPlacing={createOrder.isPending}
              onUpdateQty={updateQty}
              onRemove={removeFromCart}
              onClear={clearCart}
              onSendToKitchen={handleSendToKitchen}
              activeOrders={(takeawayData?.orders ?? []).filter(o => o.status !== 'cancelled')}
            />
          ) : (
            <OrderPanel
              confirmedTable={confirmedTable}
              activeOrder={activeOrder}
              isLoadingOrder={!!confirmedTable && tableOrdersLoading && !tableOrders}
              cart={cart}
              currency={currency}
              subtotal={subtotal}
              tax={tax}
              total={total}
              taxInclusive={taxInclusive}
              taxRate={taxRate}
              isPlacing={createOrder.isPending}
              isAddingItems={addOrderItems.isPending}
              isRemovingItem={removeOrderItem.isPending}
              isUpdatingQty={updateOrderItemQty.isPending}
              onUpdateQty={updateQty}
              onRemove={removeFromCart}
              onClear={clearCart}
              onSendToKitchen={handleSendToKitchen}
              onSendNextBatch={handleSendNextBatch}
              onRemoveOrderItem={handleRemoveOrderItem}
              onUpdateOrderItemQty={handleUpdateOrderItemQty}
            />
          )}
        </div>
      </div>

      {/* Mobile bottom tab bar */}
      <div className="flex border-t border-gray-200 bg-white md:hidden flex-shrink-0">
        <button
          onClick={() => setMobileTab('menu')}
          className={`flex flex-1 items-center justify-center gap-2 py-3 text-sm font-medium transition-colors ${mobileTab === 'menu' ? 'text-blue-600 border-t-2 border-blue-600 -mt-px' : 'text-gray-500'}`}
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
          Menu
        </button>
        <button
          onClick={() => setMobileTab('order')}
          className={`flex flex-1 items-center justify-center gap-2 py-3 text-sm font-medium transition-colors ${mobileTab === 'order' ? 'text-blue-600 border-t-2 border-blue-600 -mt-px' : 'text-gray-500'}`}
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
          </svg>
          Order
          {tabBadge > 0 && (
            <span className="flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
              {tabBadge > 99 ? '99+' : tabBadge}
            </span>
          )}
        </button>
      </div>

      {pendingSwitch && (
        <Modal
          open
          onClose={() => setPendingSwitch(null)}
          title="Unfinished Cart"
          size="sm"
        >
          <p className="text-sm text-gray-600 mb-5">
            You have <strong>{cart.length} item{cart.length !== 1 ? 's' : ''}</strong> staged
            for Table <strong>{confirmedTable}</strong>. Switching will discard them.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setPendingSwitch(null)}>
              Keep Table {confirmedTable}
            </Button>
            <Button variant="danger" onClick={confirmSwitch}>
              Discard &amp; switch to Table {pendingSwitch}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ── Takeaway order panel ──────────────────────────────────────────────────────

const TAKEAWAY_STATUS_COLORS: Record<string, string> = {
  pending:   'bg-amber-100 text-amber-700',
  confirmed: 'bg-blue-100 text-blue-700',
  preparing: 'bg-orange-100 text-orange-700',
  ready:     'bg-green-100 text-green-700',
  delivered: 'bg-gray-100 text-gray-500',
  cancelled: 'bg-red-100 text-red-700',
};

interface TakeawayOrderPanelProps {
  cart: CartItem[];
  currency: string;
  subtotal: number;
  tax: number;
  total: number;
  taxInclusive: boolean;
  taxRate: number;
  customerName: string;
  customerPhone: string;
  onCustomerNameChange: (v: string) => void;
  onCustomerPhoneChange: (v: string) => void;
  isPlacing: boolean;
  onUpdateQty: (menuItemId: string, delta: number) => void;
  onRemove: (menuItemId: string) => void;
  onClear: () => void;
  onSendToKitchen: () => void;
  activeOrders: Order[];
}

import { OrderItemRow } from '@/components/pos/OrderItemRow';

function TakeawayOrderPanel({
  cart, currency, subtotal, tax, total, taxInclusive, taxRate,
  customerName, customerPhone, onCustomerNameChange, onCustomerPhoneChange,
  isPlacing, onUpdateQty, onRemove, onClear, onSendToKitchen, activeOrders,
}: TakeawayOrderPanelProps) {
  const hasCart = cart.length > 0;
  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden border-l border-gray-200 bg-white">
      {/* Customer details */}
      <div className="flex-shrink-0 border-b border-gray-100 px-4 py-3 space-y-2 bg-orange-50">
        <p className="text-xs font-semibold uppercase tracking-wide text-orange-700">Customer (optional)</p>
        <input
          type="text"
          placeholder="Customer name"
          value={customerName}
          onChange={(e) => onCustomerNameChange(e.target.value)}
          className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm placeholder-gray-400 focus:border-orange-400 focus:outline-none focus:ring-1 focus:ring-orange-300"
        />
        <input
          type="tel"
          placeholder="Phone number"
          value={customerPhone}
          onChange={(e) => onCustomerPhoneChange(e.target.value)}
          className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm placeholder-gray-400 focus:border-orange-400 focus:outline-none focus:ring-1 focus:ring-orange-300"
        />
      </div>

      {/* Cart items */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {hasCart ? (
          <div className="py-1">
            {cart.map((item) => (
              <OrderItemRow
                key={item.menuItemId}
                item={item}
                currency={currency}
                isRequired={TAKEAWAY_REQUIRED_IDS.has(item.menuItemId)}
                onIncrement={() => onUpdateQty(item.menuItemId, 1)}
                onDecrement={() => onUpdateQty(item.menuItemId, -1)}
                onRemove={() => onRemove(item.menuItemId)}
              />
            ))}
          </div>
        ) : (
          <>
            {/* Active takeaway orders list */}
            {activeOrders.length > 0 ? (
              <div className="p-3 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 px-1">Active Takeaway Orders</p>
                {activeOrders.map((order) => (
                  <Link
                    key={order.id}
                    href={`/orders/${order.id}`}
                    className="flex items-center justify-between rounded-lg border border-gray-200 bg-white px-3 py-2.5 shadow-sm hover:border-orange-300 hover:shadow-md transition-all"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">
                        {order.customerName ?? 'Walk-in'}
                      </p>
                      <p className="text-xs text-gray-400 font-mono">#{order.id.slice(-8)}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1 flex-shrink-0 ml-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${TAKEAWAY_STATUS_COLORS[order.status] ?? 'bg-gray-100 text-gray-600'}`}>
                        {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                      </span>
                      <span className="text-xs font-semibold text-gray-700">{currency}{parseFloat(order.total).toFixed(2)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="flex h-full min-h-[8rem] items-center justify-center">
                <p className="text-center text-sm text-gray-400 px-4">
                  Tap items on the left to build a takeaway order
                </p>
              </div>
            )}
          </>
        )}
      </div>

      {/* Footer */}
      <div className="flex-shrink-0 border-t border-gray-100 bg-gray-50 px-4 py-3 space-y-2.5">
        {hasCart && (
          <div className="space-y-1 text-sm">
            <div className="flex justify-between text-gray-500">
              <span>Subtotal</span>
              <span>{currency}{subtotal.toFixed(2)}</span>
            </div>
            {!taxInclusive && (
              <div className="flex justify-between text-gray-500">
                <span>Tax ({(taxRate * 100).toFixed(0)}%)</span>
                <span>{currency}{tax.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-gray-200 pt-1.5 text-base font-bold text-gray-900">
              <span>Total</span>
              <span>{currency}{total.toFixed(2)}</span>
            </div>
          </div>
        )}
        <div className="flex gap-2">
          {hasCart && (
            <Button variant="secondary" size="sm" onClick={onClear} disabled={isPlacing} className="flex-shrink-0">
              Clear
            </Button>
          )}
          <Button
            size="sm"
            onClick={onSendToKitchen}
            loading={isPlacing}
            disabled={!hasCart}
            className="flex-1"
          >
            {hasCart ? `Send to Kitchen (${cartCount} item${cartCount !== 1 ? 's' : ''})` : 'Add items to order'}
          </Button>
        </div>
      </div>
    </div>
  );
}
