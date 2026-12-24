'use client';
import { useState } from 'react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { useRestaurantContext } from '@/context/RestaurantContext';
import {
  useDeactivateInventoryItem,
  useInventoryItems,
  useNetInventory,
  useInventoryLogs,
  useRawBatches,
} from '@/hooks/useInventory';
import { useMenuItems } from '@/hooks/useMenu';
import { usePermissions } from '@/hooks/usePermissions';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { PageSpinner } from '@/components/ui/Spinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { BulkPurchaseModal } from '@/components/inventory/BulkPurchaseModal';
import { KitchenUpdateModal } from '@/components/inventory/KitchenUpdateModal';
import { AddItemModal } from '@/components/inventory/AddItemModal';
import type { InventoryItem } from '@/lib/types';

type ActiveModal = 'bulkPurchase' | 'kitchenUpdate' | 'addItem' | 'editItem' | null;

const LOW_STOCK_THRESHOLD = 5;

export default function InventoryPage() {
  const { restaurantId } = useRestaurantContext();
  const perms = usePermissions();
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [removingItem, setRemovingItem] = useState<InventoryItem | null>(null);
  const [logsTab, setLogsTab] = useState<'all' | 'processing' | 'adjustments'>('all');
  const [showAllBatches, setShowAllBatches] = useState(false);
  const deactivateItem = useDeactivateInventoryItem(restaurantId);

  const { data: items = [], isLoading: itemsLoading, error: itemsError } = useInventoryItems(restaurantId);
  const { data: netInventory = [], isLoading: netLoading } = useNetInventory(restaurantId);
  const { data: rawBatches = [], isLoading: batchesLoading } = useRawBatches(restaurantId, undefined, showAllBatches);
  const { data: logs, isLoading: logsLoading } = useInventoryLogs(restaurantId, logsTab);
  const { data: menuItems = [] } = useMenuItems(restaurantId);

  const isLoading = itemsLoading || netLoading;
  const stockMap  = new Map(netInventory.map((n) => [n.itemId, n]));

  // Which menu items are currently out of stock because of each ingredient?
  // Built from the menu API's stockLimitingIngredient (binding constraint).
  const blockedByIngredient = new Map<string, string[]>();
  for (const m of menuItems) {
    if (m.availableServings !== 0) continue;
    const lim = m.stockLimitingIngredient;
    if (!lim) continue;
    const list = blockedByIngredient.get(lim.inventoryItemId) ?? [];
    list.push(m.name);
    blockedByIngredient.set(lim.inventoryItemId, list);
  }

  const handleDeactivate = async () => {
    if (!removingItem) return;
    try {
      await deactivateItem.mutateAsync(removingItem.id);
      toast.success(`${removingItem.name} removed from inventory`);
      setRemovingItem(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove inventory item');
    }
  };

  if (isLoading) return <PageSpinner />;

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Inventory</h1>
          <p className="text-sm text-gray-500">{items.length} items tracked</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary" size="sm"
            disabled={!perms.canAddInventoryItem}
            title={!perms.canAddInventoryItem ? 'Managers and owners only' : undefined}
            onClick={() => setActiveModal('addItem')}
          >+ Add Item</Button>
          <Button
            variant="secondary" size="sm"
            disabled={!perms.canPurchaseStock}
            title={!perms.canPurchaseStock ? 'Managers and owners only' : undefined}
            onClick={() => setActiveModal('bulkPurchase')}
          >Purchase Inventory</Button>
          <Button
            variant="secondary" size="sm"
            disabled={!perms.canProcessStock}
            title={!perms.canProcessStock ? 'Managers, owners, and kitchen only' : undefined}
            onClick={() => setActiveModal('kitchenUpdate')}
          >Kitchen Update</Button>
        </div>
      </div>

      {itemsError && <ErrorMessage error={itemsError} />}

      {/* Usable stock levels */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-gray-100 px-5 py-4">
          <h2 className="font-semibold text-gray-900">Usable Stock</h2>
          <p className="text-xs text-gray-400 mt-0.5">Only usable (processed) inventory — available for orders</p>
        </div>
        <table className="min-w-full divide-y divide-gray-100 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Item</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Unit</th>
              <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Available</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Status</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Updated</th>
              <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 bg-white">
            {items.length === 0 ? (
              <tr><td colSpan={6} className="px-5 py-8 text-center text-gray-400">No inventory items. Add one to get started.</td></tr>
            ) : (
              items.map((item) => {
                const stock = stockMap.get(item.id);
                const qty   = stock ? parseFloat(stock.quantityAvailable) : 0;
                const isLow = qty > 0 && qty < LOW_STOCK_THRESHOLD;
                const isOut = qty === 0;

                return (
                  <tr key={item.id} className={isOut ? 'bg-red-50' : isLow ? 'bg-orange-50' : ''}>
                    <td className="px-5 py-3 font-medium text-gray-900">{item.name}</td>
                    <td className="px-5 py-3 text-gray-500">{item.unit}</td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-gray-900">{qty.toFixed(4)}</td>
                    <td className="px-5 py-3">
                      <div>
                        {isOut  ? <Badge variant="red">Out of stock</Badge>
                         : isLow ? <Badge variant="orange">Low stock</Badge>
                                  : <Badge variant="green">In stock</Badge>}
                        {isOut && !stock && (
                          <p className="mt-1 text-xs text-gray-500">No usable stock yet — process a batch</p>
                        )}
                        {blockedByIngredient.get(item.id)?.length ? (
                          <p className="mt-1 text-xs text-red-600">
                            Blocks menu: {blockedByIngredient.get(item.id)!.join(', ')}
                          </p>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-xs text-gray-400">
                      {stock ? format(new Date(stock.updatedAt), 'MMM d, HH:mm') : '—'}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!perms.canAddInventoryItem}
                          title={!perms.canAddInventoryItem ? 'Managers and owners only' : undefined}
                          onClick={() => {
                            setEditingItem(item);
                            setActiveModal('editItem');
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-red-600 hover:text-red-700"
                          disabled={!perms.canAddInventoryItem}
                          title={!perms.canAddInventoryItem ? 'Managers and owners only' : undefined}
                          onClick={() => setRemovingItem(item)}
                        >
                          Remove
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Raw inventory batches */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-gray-100 px-5 py-4 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-gray-900">Raw Inventory Batches</h2>
            <p className="text-xs text-gray-400 mt-0.5">Purchased stock awaiting processing — only for items configured to require processing</p>
          </div>
          <button
            onClick={() => setShowAllBatches((v) => !v)}
            className="text-xs text-blue-600 hover:underline"
          >
            {showAllBatches ? 'Hide empty batches' : 'Show all batches'}
          </button>
        </div>
        {batchesLoading ? (
          <div className="py-6 flex justify-center"><PageSpinner /></div>
        ) : (
          <table className="min-w-full divide-y divide-gray-100 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Item</th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Supplier</th>
                <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Purchased</th>
                <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Remaining</th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Purchase Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 bg-white">
              {rawBatches.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-gray-400">
                    {showAllBatches ? 'No batches found.' : 'No batches with remaining stock. Purchase raw inventory to get started.'}
                  </td>
                </tr>
              ) : (
                rawBatches.map((b) => {
                  const purchased  = parseFloat(b.quantityPurchased);
                  const remaining  = parseFloat(b.quantityRemaining);
                  const isEmpty    = remaining === 0;
                  const pctUsed    = purchased > 0 ? ((purchased - remaining) / purchased) * 100 : 0;

                  return (
                    <tr key={b.id} className={isEmpty ? 'bg-gray-50 opacity-60' : ''}>
                      <td className="px-5 py-3 font-medium text-gray-900">{b.item.name}</td>
                      <td className="px-5 py-3 text-gray-500">{b.supplierName ?? <span className="text-gray-300">—</span>}</td>
                      <td className="px-5 py-3 text-right font-mono text-gray-600">{purchased.toFixed(4)} {b.item.unit}</td>
                      <td className="px-5 py-3 text-right">
                        <span className={`font-mono font-semibold ${isEmpty ? 'text-gray-400' : remaining < purchased * 0.2 ? 'text-orange-600' : 'text-gray-900'}`}>
                          {remaining.toFixed(4)}
                        </span>
                        {!isEmpty && (
                          <span className="ml-1 text-xs text-gray-400">({pctUsed.toFixed(0)}% used)</span>
                        )}
                        {isEmpty && <Badge variant="gray" className="ml-2">Empty</Badge>}
                      </td>
                      <td className="px-5 py-3 text-xs text-gray-400">{format(new Date(b.purchaseDate), 'MMM d, yyyy')}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Activity Logs */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-gray-100 px-5 py-4 flex items-center gap-4">
          <h2 className="font-semibold text-gray-900">Activity Logs</h2>
          <div className="flex gap-1 text-sm">
            {(['all', 'processing', 'adjustments'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setLogsTab(tab)}
                className={`rounded-md px-3 py-1 capitalize transition-colors ${logsTab === tab ? 'bg-blue-100 text-blue-700 font-medium' : 'text-gray-500 hover:bg-gray-100'}`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {logsLoading ? (
          <div className="py-8 text-center"><PageSpinner /></div>
        ) : (
          <div className="divide-y divide-gray-50 text-sm max-h-96 overflow-y-auto">
            {(logsTab === 'all' || logsTab === 'processing') &&
              (logs?.processingLogs ?? []).map((l) => (
                <div key={l.id} className="px-5 py-3 flex items-center justify-between">
                  <div>
                    <span className="font-medium text-blue-700">PROCESS</span>
                    <span className="mx-2 text-gray-400">·</span>
                    <span className="text-gray-700">{l.inputItem.name}</span>
                    {l.supplierName && (
                      <span className="mx-1 text-gray-400">· {l.supplierName}</span>
                    )}
                    <span className="mx-1 text-gray-400">|</span>
                    <span className="text-xs text-gray-500">
                      {parseFloat(l.inputQuantity).toFixed(4)} → {parseFloat(l.outputQuantity).toFixed(4)} {l.inputItem.unit}
                      {' '}({parseFloat(l.yieldPercentage).toFixed(1)}% yield · {parseFloat(l.wastageQuantity).toFixed(4)} waste)
                    </span>
                  </div>
                  <span className="text-xs text-gray-400 shrink-0 ml-3">{format(new Date(l.createdAt), 'MMM d, HH:mm')}</span>
                </div>
              ))}
            {(logsTab === 'all' || logsTab === 'adjustments') &&
              (logs?.adjustments ?? []).map((a) => {
                const delta = parseFloat(a.adjustmentQuantity);
                return (
                  <div key={a.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <span className={`font-medium ${delta < 0 ? 'text-red-600' : 'text-green-600'}`}>ADJUST</span>
                      <span className="mx-2 text-gray-400">·</span>
                      <span className="text-gray-700">{a.item.name}</span>
                      <span className="mx-1 text-gray-400">|</span>
                      <span className="text-xs text-gray-500">
                        {delta > 0 ? '+' : ''}{delta.toFixed(4)} {a.item.unit}
                        {' · '}{a.reason.replace('_', ' ')}
                      </span>
                    </div>
                    <span className="text-xs text-gray-400 shrink-0 ml-3">{format(new Date(a.createdAt), 'MMM d, HH:mm')}</span>
                  </div>
                );
              })}
            {(logs?.processingLogs.length === 0 && logs?.adjustments.length === 0) && (
              <p className="px-5 py-8 text-center text-gray-400">No activity yet</p>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      <AddItemModal
        key={`${activeModal}-${editingItem?.id ?? ''}`}
        restaurantId={restaurantId}
        open={activeModal === 'addItem' || activeModal === 'editItem'}
        item={activeModal === 'editItem' ? editingItem : null}
        onClose={() => {
          setActiveModal(null);
          setEditingItem(null);
        }}
      />
      <BulkPurchaseModal  restaurantId={restaurantId} items={items} open={activeModal === 'bulkPurchase'}  onClose={() => setActiveModal(null)} />
      <KitchenUpdateModal restaurantId={restaurantId} batches={rawBatches} items={items} open={activeModal === 'kitchenUpdate'} onClose={() => setActiveModal(null)} />
      <Modal
        open={!!removingItem}
        onClose={() => setRemovingItem(null)}
        title="Remove Inventory Item"
        size="sm"
      >
        <p className="text-sm text-gray-600">
          Remove <strong>{removingItem?.name}</strong> from active inventory? Historical records are preserved.
          Ingredients still used by a menu recipe or with remaining stock cannot be removed.
        </p>
        <div className="flex justify-end gap-2 pt-5">
          <Button type="button" variant="ghost" onClick={() => setRemovingItem(null)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={deactivateItem.isPending}
            onClick={handleDeactivate}
          >
            Remove Item
          </Button>
        </div>
      </Modal>
    </div>
  );
}
