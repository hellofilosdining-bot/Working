'use client';
import { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { toast } from 'sonner';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useMenuCategories, useMenuItems } from '@/hooks/useMenu';
import {
  useOrdersByTable,
  useCreateOrder,
  useAddOrderItems,
  useRemoveOrderItem,
  useUpdateOrderItemQty,
} from '@/hooks/useOrders';
import { useRestaurant } from '@/hooks/useRestaurant';
import { ApiResponseError } from '@/lib/api';
import { generateUUID } from '@/lib/uuid';
import type { MenuItem, FoodTag, Order, OrderStatus } from '@/lib/types';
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
    if (!item.isAvailable || !confirmedTable) return;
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
    setCart((prev) =>
      prev.map((c) => c.menuItemId === menuItemId ? { ...c, quantity: c.quantity + delta } : c)
          .filter((c) => c.quantity > 0),
    );
  }, [cart, menuItems]);

  const removeFromCart = useCallback((menuItemId: string) => {
    setCart((prev) => prev.filter((c) => c.menuItemId !== menuItemId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    idemKeyRef.current = generateUUID();
  }, []);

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
    if (!cart.length || !confirmedTable || activeOrder) return;
    try {
      await createOrder.mutateAsync({
        tableNumber: confirmedTable,
        items: cart.map((c) => ({ menuItemId: c.menuItemId, quantity: c.quantity })),
        allowMissingRecipes: true,
        idempotencyKey: idemKeyRef.current,
      });
      toast.success(`Order sent to kitchen — Table ${confirmedTable}`);
      clearCart();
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

  const tabBadge = cart.reduce((s, c) => s + c.quantity, 0)
    + (activeOrder?.items.reduce((s, i) => s + i.quantity, 0) ?? 0);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">

      <TableSelector
        confirmedTable={confirmedTable}
        onSelect={selectTable}
      />

      {/* Mobile category pills — only shown when a table is active; hidden on md+ */}
      {confirmedTable && (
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
            disabled={!confirmedTable}
          />
        </div>

        {/* Menu grid — hidden on mobile when order tab is active */}
        <div className={`flex-1 overflow-y-auto bg-gray-50 p-4 ${mobileTab === 'order' ? 'hidden md:block' : ''}`}>
          {!confirmedTable ? (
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
