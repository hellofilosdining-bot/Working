'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { OrderItemRow } from './OrderItemRow';
import { OrderStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import type { CartItem } from '@/app/(app)/pos/page';
import type { BatchStatus, Order, OrderBatch, OrderItem } from '@/lib/types';

const BATCH_STATUS_LABEL: Record<BatchStatus, string> = {
  placed:    'Sent',
  confirmed: 'Confirmed',
  preparing: 'Cooking',
  ready:     'Ready!',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const BATCH_STATUS_COLOR: Record<BatchStatus, string> = {
  placed:    'text-blue-500',
  confirmed: 'text-blue-600',
  preparing: 'text-orange-500',
  ready:     'text-green-600',
  delivered: 'text-gray-400',
  cancelled: 'text-red-500',
};

const EMPTY_BATCHES: OrderBatch[] = [];

interface Props {
  confirmedTable: string;
  activeOrder: Order | null;
  isLoadingOrder: boolean;
  cart: CartItem[];
  currency: string;
  subtotal: number;
  tax: number;
  total: number;
  taxInclusive: boolean;
  taxRate: number;
  isPlacing: boolean;
  isAddingItems: boolean;
  isRemovingItem: boolean;
  isUpdatingQty: boolean;
  onUpdateQty: (menuItemId: string, delta: number) => void;
  onRemove: (menuItemId: string) => void;
  onClear: () => void;
  onSendToKitchen: () => void;
  onSendNextBatch: () => void;
  onRemoveOrderItem: (itemId: string) => void;
  onUpdateOrderItemQty: (itemId: string, quantity: number) => void;
}

export function OrderPanel({
  confirmedTable, activeOrder, isLoadingOrder,
  cart, currency, subtotal, tax, total,
  taxInclusive, taxRate, isPlacing, isAddingItems,
  isRemovingItem, isUpdatingQty, onUpdateQty, onRemove, onClear,
  onSendToKitchen, onSendNextBatch, onRemoveOrderItem, onUpdateOrderItemQty,
}: Props) {

  const isPaid        = activeOrder?.paymentStatus === 'paid';
  const isClosed      = activeOrder?.status === 'delivered';
  const hasCart       = cart.length > 0;
  const serverBatches = useMemo(() => activeOrder?.batches ?? EMPTY_BATCHES, [activeOrder?.batches]);

  const assignedItemIds = useMemo(
    () => new Set(serverBatches.flatMap((b) => b.items.map((i) => i.id))),
    [serverBatches],
  );

  const untrackedItems = activeOrder
    ? activeOrder.items.filter((i) => !assignedItemIds.has(i.id))
    : [];

  const allBatchesReady = serverBatches.length > 0
    && untrackedItems.length === 0
    && serverBatches.every((batch) => ['ready', 'delivered', 'cancelled'].includes(batch.status))
    && serverBatches.some((batch) => ['ready', 'delivered'].includes(batch.status));

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden border-l border-gray-200 bg-white">

      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="flex-shrink-0 border-b border-gray-100 px-4 py-3">
        {confirmedTable ? (
          <div className="flex items-center justify-between">
            <div>
              <p className="text-base font-bold text-gray-900">Table {confirmedTable}</p>
              {activeOrder ? (
                <div className="mt-0.5 flex items-center gap-1.5">
                  <OrderStatusBadge status={activeOrder.status} />
                  {isPaid && (
                    <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs font-semibold text-green-700">
                      Paid
                    </span>
                  )}
                  {isClosed && !isPaid && (
                    <span className="rounded bg-purple-100 px-1.5 py-0.5 text-xs font-semibold text-purple-700">
                      Awaiting Bill
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-xs text-gray-400">New order</p>
              )}
            </div>
            {activeOrder && (
              <Link
                href={`/orders/${activeOrder.id}`}
                className="rounded-md px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 transition-colors"
              >
                View →
              </Link>
            )}
          </div>
        ) : (
          <p className="text-sm font-medium text-gray-400">No table selected</p>
        )}
      </div>

      {/* ── Items area ──────────────────────────────────────────────────────── */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {isLoadingOrder ? (
          <div className="flex h-32 items-center justify-center">
            <Spinner className="h-5 w-5" />
          </div>

        ) : activeOrder ? (
          <div>
            {/* Sent batches — live status from server */}
            {serverBatches.map((batch) => {
              if (batch.items.length === 0) return null;
              return (
                <div key={batch.id}>
                  <SectionDivider
                    label={`Batch ${batch.sequence}`}
                    statusLabel={BATCH_STATUS_LABEL[batch.status]}
                    statusColorClass={BATCH_STATUS_COLOR[batch.status]}
                    muted={batch.status === 'delivered'}
                    pending={false}
                  />
                  <div className="divide-y divide-gray-50 py-1">
                    {batch.items.map((item) => (
                      <ActiveOrderItemRow
                        key={item.id}
                        item={item}
                        currency={currency}
                        locked={true}
                        isUpdatingQty={isUpdatingQty}
                        isRemoving={isRemovingItem}
                        onIncrement={() => onUpdateOrderItemQty(item.id, item.quantity + 1)}
                        onDecrement={() => onUpdateOrderItemQty(item.id, item.quantity - 1)}
                        onRemove={() => onRemoveOrderItem(item.id)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Untracked items (legacy orders without batch assignment) */}
            {untrackedItems.length > 0 && (
              <div className="divide-y divide-gray-50 py-1">
                {untrackedItems.map((item) => (
                  <ActiveOrderItemRow
                    key={item.id}
                    item={item}
                    currency={currency}
                    locked={isPaid || isClosed}
                    isUpdatingQty={isUpdatingQty}
                    isRemoving={isRemovingItem}
                    onIncrement={() => onUpdateOrderItemQty(item.id, item.quantity + 1)}
                    onDecrement={() => onUpdateOrderItemQty(item.id, item.quantity - 1)}
                    onRemove={() => onRemoveOrderItem(item.id)}
                  />
                ))}
              </div>
            )}

            {/* Staged cart additions — available until payment */}
            {hasCart && !isPaid && (
              <>
                <SectionDivider
                  label={`Batch ${serverBatches.length + 1}`}
                  statusLabel="Not sent"
                  statusColorClass="text-blue-500"
                  muted={false}
                  pending
                />
                <div className="py-1">
                  {cart.map((item) => (
                    <OrderItemRow
                      key={item.menuItemId}
                      item={item}
                      currency={currency}
                      onIncrement={() => onUpdateQty(item.menuItemId, 1)}
                      onDecrement={() => onUpdateQty(item.menuItemId, -1)}
                      onRemove={() => onRemove(item.menuItemId)}
                    />
                  ))}
                </div>
              </>
            )}

            {isPaid && activeOrder.items.length === 0 && (
              <div className="flex h-24 items-center justify-center">
                <p className="text-sm text-gray-400">No items</p>
              </div>
            )}
          </div>

        ) : hasCart ? (
          <div className="py-1">
            {cart.map((item) => (
              <OrderItemRow
                key={item.menuItemId}
                item={item}
                currency={currency}
                onIncrement={() => onUpdateQty(item.menuItemId, 1)}
                onDecrement={() => onUpdateQty(item.menuItemId, -1)}
                onRemove={() => onRemove(item.menuItemId)}
              />
            ))}
          </div>

        ) : (
          <div className="flex h-full min-h-[8rem] items-center justify-center">
            <p className="text-center text-sm text-gray-400 px-4">
              {confirmedTable ? 'Tap items on the left to add them' : 'Select a table to start'}
            </p>
          </div>
        )}
      </div>

      {/* ── Footer ──────────────────────────────────────────────────────────── */}
      {activeOrder ? (
        <ActiveOrderFooter
          order={activeOrder}
          currency={currency}
          cart={cart}
          isPaid={isPaid}
          isClosed={isClosed}
          isAddingItems={isAddingItems}
          isReadyForBilling={allBatchesReady}
          onSendNextBatch={onSendNextBatch}
          onClear={onClear}
        />
      ) : (
        <NewOrderFooter
          hasCart={hasCart}
          currency={currency}
          subtotal={subtotal}
          tax={tax}
          total={total}
          taxInclusive={taxInclusive}
          taxRate={taxRate}
          isPlacing={isPlacing}
          confirmedTable={confirmedTable}
          onClear={onClear}
          onSendToKitchen={onSendToKitchen}
        />
      )}

    </div>
  );
}

// ── Section divider ──────────────────────────────────────────────────────────

interface SectionDividerProps {
  label: string;
  statusLabel: string;
  statusColorClass: string;
  muted: boolean;
  pending?: boolean;
}

function SectionDivider({ label, statusLabel, statusColorClass, muted, pending }: SectionDividerProps) {
  const lineClass = pending
    ? 'border-dashed border-blue-200'
    : muted
      ? 'border-gray-200'
      : 'border-gray-300';

  return (
    <div className="mx-4 my-2 flex items-center gap-2">
      <div className={`flex-1 border-t ${lineClass}`} />
      <span className="flex-shrink-0 text-xs font-semibold uppercase tracking-wide text-gray-500">
        {label}
      </span>
      <span className={`flex-shrink-0 text-xs font-bold uppercase tracking-wide ${statusColorClass}`}>
        — {statusLabel}
      </span>
      <div className={`flex-1 border-t ${lineClass}`} />
    </div>
  );
}

// ── Active order item row ─────────────────────────────────────────────────────

interface ActiveOrderItemRowProps {
  item: OrderItem;
  currency: string;
  locked: boolean;
  isUpdatingQty: boolean;
  isRemoving: boolean;
  onIncrement: () => void;
  onDecrement: () => void;
  onRemove: () => void;
}

function ActiveOrderItemRow({
  item, currency, locked, isUpdatingQty, isRemoving,
  onIncrement, onDecrement, onRemove,
}: ActiveOrderItemRowProps) {
  const lineTotal = parseFloat(item.subtotal);

  return (
    <div className="flex items-center gap-2 px-3 py-2.5 hover:bg-gray-50">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-gray-900 truncate leading-tight">{item.name}</p>
        <p className="text-xs text-gray-400">{currency}{parseFloat(item.unitPrice).toFixed(2)} each</p>
      </div>

      {locked ? (
        <span className="flex-shrink-0 rounded bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600">
          ×{item.quantity}
        </span>
      ) : (
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            type="button"
            onClick={onDecrement}
            disabled={isUpdatingQty || isRemoving}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-gray-200 text-gray-500
                       hover:border-red-300 hover:text-red-500 text-sm font-bold transition-colors
                       disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-gray-200 disabled:hover:text-gray-500"
          >
            −
          </button>
          <span className="w-5 text-center text-sm font-bold text-gray-900">{item.quantity}</span>
          <button
            type="button"
            onClick={onIncrement}
            disabled={isUpdatingQty || isRemoving}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-gray-200 text-gray-500
                       hover:border-blue-300 hover:text-blue-600 text-sm font-bold transition-colors
                       disabled:opacity-30"
          >
            +
          </button>
        </div>
      )}

      <span className="w-14 flex-shrink-0 text-right text-sm font-semibold text-gray-900">
        {currency}{lineTotal.toFixed(2)}
      </span>

      {!locked && (
        <button
          type="button"
          onClick={onRemove}
          disabled={isRemoving || isUpdatingQty}
          className="flex-shrink-0 rounded p-0.5 text-gray-300 hover:text-red-500 transition-colors
                     disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:text-gray-300"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
}

// ── Active order footer ───────────────────────────────────────────────────────

interface ActiveOrderFooterProps {
  order: Order;
  currency: string;
  cart: CartItem[];
  isPaid: boolean;
  isClosed: boolean;
  isAddingItems: boolean;
  isReadyForBilling: boolean;
  onSendNextBatch: () => void;
  onClear: () => void;
}

function ActiveOrderFooter({
  order, currency, cart, isPaid, isClosed, isAddingItems, isReadyForBilling,
  onSendNextBatch, onClear,
}: ActiveOrderFooterProps) {
  const hasCart   = cart.length > 0;
  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);
  const batchNum  = (order.batches?.length ?? 0) + 1;

  return (
    <div className="flex-shrink-0 border-t border-gray-100 px-4 py-3 space-y-3">

      <div className="space-y-1 text-sm">
        <div className="flex justify-between text-gray-500">
          <span>Subtotal</span>
          <span>{currency}{parseFloat(order.subtotal).toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-gray-500">
          <span>Tax</span>
          <span>{currency}{parseFloat(order.tax).toFixed(2)}</span>
        </div>
        <div className="flex justify-between border-t border-gray-200 pt-1.5 text-base font-bold text-gray-900">
          <span>Total</span>
          <span>{currency}{parseFloat(order.total).toFixed(2)}</span>
        </div>
      </div>

      {isReadyForBilling && !isPaid && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-xs font-medium text-emerald-700">
          All kitchen batches are ready. This order is available for billing.
        </p>
      )}

      {/* Send next batch — available until payment */}
      {!isPaid && hasCart && (
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={onClear} disabled={isAddingItems} className="flex-shrink-0">
            Clear
          </Button>
          <Button size="sm" onClick={onSendNextBatch} loading={isAddingItems} className="flex-1">
            Send Batch {batchNum} ({cartCount} item{cartCount !== 1 ? 's' : ''})
          </Button>
        </div>
      )}
      {isClosed && !isPaid && (
        <div className="rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-center">
          <p className="text-xs font-semibold text-purple-700">Table closed — awaiting bill</p>
        </div>
      )}

      {isPaid && (
        <p className="text-center text-sm font-medium text-green-600">Order paid ✓</p>
      )}
    </div>
  );
}

// ── New order footer (cart mode) ──────────────────────────────────────────────

interface NewOrderFooterProps {
  hasCart: boolean;
  currency: string;
  subtotal: number;
  tax: number;
  total: number;
  taxInclusive: boolean;
  taxRate: number;
  isPlacing: boolean;
  confirmedTable: string;
  onClear: () => void;
  onSendToKitchen: () => void;
}

function NewOrderFooter({
  hasCart, currency, subtotal, tax, total, taxInclusive, taxRate,
  isPlacing, confirmedTable, onClear, onSendToKitchen,
}: NewOrderFooterProps) {
  return (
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
          disabled={!hasCart || !confirmedTable}
          className="flex-1"
        >
          Send to Kitchen
        </Button>
      </div>
    </div>
  );
}
