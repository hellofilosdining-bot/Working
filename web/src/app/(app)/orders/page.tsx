'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useCancelBatch, useCancelOrder, useOrders, useUpdateBatchStatus, useUpdateOrderStatus } from '@/hooks/useOrders';
import { ApiResponseError } from '@/lib/api';
import { PageSpinner } from '@/components/ui/Spinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import type { BatchStatus, Order, OrderBatch, OrderStatus } from '@/lib/types';
import { BATCH_TRANSITIONS, ORDER_TRANSITIONS } from '@/lib/types';
import { usePermissions } from '@/hooks/usePermissions';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { getSocket } from '@/lib/socket';
import { playNotificationSound } from '@/lib/notificationSound';

// ── Constants ────────────────────────────────────────────────────────────────

const ACTIVE_BATCH_STATUSES: BatchStatus[]  = ['placed', 'confirmed', 'preparing'];
const DONE_BATCH_STATUSES: BatchStatus[]    = ['ready', 'delivered'];
const ACTIVE_ORDER_STATUSES: OrderStatus[]  = ['pending', 'confirmed', 'preparing'];

const BATCH_PRIORITY: Record<BatchStatus, number> = {
  placed: 0, confirmed: 1, preparing: 2, ready: 3, delivered: 4, cancelled: 5,
};

const STATUS_LABEL: Record<BatchStatus | 'pending', string> = {
  placed: 'NEW', confirmed: 'SENT', preparing: 'COOKING',
  ready: 'READY', delivered: 'DELIVERED', cancelled: 'CANCELLED', pending: '',
};

const STATUS_COLORS: Record<BatchStatus | 'pending', string> = {
  placed:    'bg-amber-100 text-amber-800 border-amber-300',
  pending:   '',
  confirmed: 'bg-blue-100  text-blue-800  border-blue-300',
  preparing: 'bg-orange-100 text-orange-800 border-orange-300',
  ready:     'bg-green-100 text-green-800 border-green-300',
  delivered: 'bg-gray-100  text-gray-500  border-gray-200',
  cancelled: 'bg-red-100 text-red-800 border-red-300',
};

const CARD_RING: Record<BatchStatus | 'pending', string> = {
  placed:    'ring-2 ring-amber-400',
  pending:   '',
  confirmed: 'ring-1 ring-blue-300',
  preparing: 'ring-1 ring-orange-300',
  ready:     'ring-1 ring-green-300',
  delivered: 'ring-1 ring-gray-200',
  cancelled: 'ring-1 ring-red-200',
};

const BATCH_NEXT_LABEL: Record<string, string> = {
  'placed→preparing':    'Confirm',
  'confirmed→preparing': 'Start Cooking',
  'preparing→ready':     'Mark Ready',
};

const ORDER_NEXT_LABEL: Record<string, string> = {
  'pending→preparing':   'Confirm',
  'confirmed→preparing': 'Start Cooking',
  'preparing→ready':     'Mark Ready',
};

// ── Batch card (new system) ───────────────────────────────────────────────────

interface BatchCardProps {
  batch: OrderBatch;
  tableNumber?: string;
  orderType?: string;
  customerName?: string | null;
  orderId: string;
  orderStatus: OrderStatus;
  restaurantId: string;
  canCancelOrder: boolean;
  showCancelOrder: boolean;
}

function CancelOrderButton({
  orderId,
  restaurantId,
  tableNumber,
}: {
  orderId: string;
  restaurantId: string;
  tableNumber?: string;
}) {
  const cancelOrder = useCancelOrder(restaurantId);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const cancel = async () => {
    try {
      await cancelOrder.mutateAsync({ orderId });
      toast.success(`Order${tableNumber ? ` for Table ${tableNumber}` : ''} cancelled`);
      setConfirmOpen(false);
    } catch (err) {
      toast.error(err instanceof ApiResponseError ? err.message : 'Failed to cancel order');
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        className="rounded-md px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
      >
        Cancel order
      </button>
      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Cancel this order?" size="sm">
        <p className="text-sm text-gray-600">
          This cancels the entire order{tableNumber ? ` for Table ${tableNumber}` : ''}. This action cannot be undone.
        </p>
        <div className="mt-5 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={cancelOrder.isPending}>
            Keep order
          </Button>
          <Button variant="danger" onClick={cancel} loading={cancelOrder.isPending}>
            Cancel order
          </Button>
        </div>
      </Modal>
    </>
  );
}

function CancelBatchButton({
  orderId,
  batchId,
  sequence,
  restaurantId,
  tableNumber,
}: {
  orderId: string;
  batchId: string;
  sequence: number;
  restaurantId: string;
  tableNumber?: string;
}) {
  const cancelBatch = useCancelBatch(restaurantId);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const cancel = async () => {
    try {
      await cancelBatch.mutateAsync({ orderId, batchId });
      toast.success(`Batch #${sequence}${tableNumber ? ` for Table ${tableNumber}` : ''} cancelled`);
      setConfirmOpen(false);
    } catch (err) {
      toast.error(err instanceof ApiResponseError ? err.message : 'Failed to cancel batch');
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        className="rounded-md px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
      >
        Cancel batch
      </button>
      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Cancel this batch?" size="sm">
        <p className="text-sm text-gray-600">
          This removes Batch #{sequence} items from the bill and restores their stock. Other batches will stay unchanged.
        </p>
        <div className="mt-5 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={cancelBatch.isPending}>
            Keep batch
          </Button>
          <Button variant="danger" onClick={cancel} loading={cancelBatch.isPending}>
            Cancel batch
          </Button>
        </div>
      </Modal>
    </>
  );
}

function BatchCard({
  batch, tableNumber, orderType, customerName, orderId, orderStatus, restaurantId, canCancelOrder, showCancelOrder,
}: BatchCardProps) {
  const updateBatch = useUpdateBatchStatus(restaurantId);
  const nextStatuses = BATCH_TRANSITIONS[batch.status] ?? [];
  const canCancel = canCancelOrder && showCancelOrder && ORDER_TRANSITIONS[orderStatus].includes('cancelled');

  const advance = async (to: BatchStatus) => {
    try {
      await updateBatch.mutateAsync({ orderId, batchId: batch.id, status: to });
    } catch (err) {
      toast.error(err instanceof ApiResponseError ? err.message : 'Failed to update batch');
    }
  };

  const effectiveStatus = batch.status as BatchStatus | 'pending';

  return (
    <div className={`bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col ${CARD_RING[effectiveStatus]}`}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold tracking-wide ${STATUS_COLORS[effectiveStatus]}`}>
            {STATUS_LABEL[effectiveStatus]}
          </span>
          <span className="text-sm font-bold text-gray-700">Batch #{batch.sequence}</span>
        </div>
        <div className="text-right">
          {orderType === 'TAKEAWAY' ? (
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-700">
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" /></svg>
                Takeaway
              </span>
              {customerName && <p className="mt-0.5 text-xs font-medium text-gray-600">{customerName}</p>}
            </div>
          ) : (
            tableNumber && <p className="text-sm font-semibold text-gray-800">Table {tableNumber}</p>
          )}
          <p className="text-xs text-gray-400">
            {formatDistanceToNow(new Date(batch.createdAt), { addSuffix: true })}
          </p>
        </div>
      </div>

      <div className="flex-1 px-4 py-3 space-y-1">
        {batch.items.length === 0 ? (
          <p className="text-sm text-gray-400 italic">No items</p>
        ) : (
          batch.items.map((item) => (
            <div key={item.id} className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-gray-800">{item.name}</span>
              <span className="flex-shrink-0 text-sm font-bold text-gray-600">×{item.quantity}</span>
            </div>
          ))
        )}
      </div>

      {/* Other transitions (non-ready batches) */}
      {batch.status !== 'ready' && nextStatuses.length > 0 && (
        <div className="px-4 pb-3 flex gap-2">
          {nextStatuses.map((to, i) => (
            <button
              key={to}
              onClick={() => advance(to)}
              disabled={updateBatch.isPending}
              className={`flex-1 rounded-lg py-3 text-sm font-semibold transition-colors disabled:opacity-50 ${
                i === 0
                  ? 'bg-gray-900 text-white hover:bg-gray-700'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {BATCH_NEXT_LABEL[`${batch.status}→${to}`] ?? to}
            </button>
          ))}
        </div>
      )}

      {canCancel && (
        <div className="px-4 pb-2 flex justify-end">
          <CancelBatchButton
            orderId={orderId}
            batchId={batch.id}
            sequence={batch.sequence}
            restaurantId={restaurantId}
            tableNumber={tableNumber}
          />
        </div>
      )}
    </div>
  );
}

// ── Legacy order card (no batches) ───────────────────────────────────────────

interface LegacyCardProps {
  order: Order;
  restaurantId: string;
  canCancelOrder: boolean;
}

function LegacyCard({ order, restaurantId, canCancelOrder }: LegacyCardProps) {
  const updateStatus = useUpdateOrderStatus(restaurantId);
  const nextStatuses = ORDER_TRANSITIONS[order.status] ?? [];
  const actionable   = nextStatuses.filter((s) => s !== 'cancelled') as OrderStatus[];
  const canCancel = canCancelOrder && nextStatuses.includes('cancelled');

  const advance = async (to: OrderStatus) => {
    try {
      await updateStatus.mutateAsync({ orderId: order.id, status: to });
    } catch (err) {
      toast.error(err instanceof ApiResponseError ? err.message : 'Failed to update order');
    }
  };

  const statusKey = order.status as BatchStatus | 'pending';
  const color     = STATUS_COLORS[statusKey] ?? STATUS_COLORS.pending;
  const ring      = CARD_RING[statusKey]  ?? CARD_RING.pending;
  const label     = STATUS_LABEL[statusKey] ?? order.status.toUpperCase();

  return (
    <div className={`bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col ${ring}`}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <div className="flex items-center gap-2">
          {order.status !== 'pending' && (
            <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold tracking-wide ${color}`}>
              {label}
            </span>
          )}
          <span className="text-xs text-gray-400 font-mono">{order.id.slice(0, 6)}</span>
        </div>
        <div className="text-right">
          {order.orderType === 'TAKEAWAY' ? (
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-700">
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" /></svg>
                Takeaway
              </span>
              {order.customerName && <p className="mt-0.5 text-xs font-medium text-gray-600">{order.customerName}</p>}
            </div>
          ) : (
            order.tableNumber && <p className="text-sm font-semibold text-gray-800">Table {order.tableNumber}</p>
          )}
          <p className="text-xs text-gray-400">
            {formatDistanceToNow(new Date(order.createdAt), { addSuffix: true })}
          </p>
        </div>
      </div>

      <div className="flex-1 px-4 py-3 space-y-1">
        {order.items.map((item) => (
          <div key={item.id} className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-medium text-gray-800">{item.name}</span>
            <span className="flex-shrink-0 text-sm font-bold text-gray-600">×{item.quantity}</span>
          </div>
        ))}
      </div>

      {actionable.length > 0 && (
        <div className="px-4 pb-3 flex gap-2">
          {actionable.map((to, i) => (
            <button
              key={to}
              onClick={() => advance(to)}
              disabled={updateStatus.isPending}
              className={`flex-1 rounded-lg py-3 text-sm font-semibold transition-colors disabled:opacity-50 ${
                i === 0
                  ? 'bg-gray-900 text-white hover:bg-gray-700'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {ORDER_NEXT_LABEL[`${order.status}→${to}`] ?? to}
            </button>
          ))}
        </div>
      )}

      {canCancel && (
        <div className="px-4 pb-2 flex justify-end">
          <CancelOrderButton
            orderId={order.id}
            restaurantId={restaurantId}
            tableNumber={order.tableNumber ?? undefined}
          />
        </div>
      )}
    </div>
  );
}

// ── KDS Page ─────────────────────────────────────────────────────────────────

export default function KDSPage() {
  const { restaurantId, role } = useRestaurantContext();
  const permissions = usePermissions();
  const router = useRouter();
  const [showDone, setShowDone] = useState(false);
  const [orderTypeFilter, setOrderTypeFilter] = useState<'ALL' | 'DINE_IN' | 'TAKEAWAY'>('ALL');

  // Hooks must be called unconditionally (rules of hooks) — redirect is a side effect
  const { data, isLoading, error } = useOrders(restaurantId, {
    paymentStatus: 'unpaid',
    orderType: orderTypeFilter === 'ALL' ? undefined : orderTypeFilter,
    limit: 100,
  });

  useEffect(() => {
    if (!restaurantId) return;

    const socket = getSocket();
    const onKitchenOrderReceived = () => {
      void playNotificationSound().catch((soundError: unknown) => {
        console.warn('[kds] unable to play new-order sound', soundError);
      });
    };

    socket.on('kitchen-order-received', onKitchenOrderReceived);
    return () => {
      socket.off('kitchen-order-received', onKitchenOrderReceived);
    };
  }, [restaurantId]);

  useEffect(() => {
    if (role === 'waiter') router.replace('/pos');
  }, [role, router]);

  if (role === 'waiter') return <PageSpinner />;
  if (isLoading) return <PageSpinner />;

  const orders = (data?.orders ?? []).filter((o) => o.status !== 'cancelled');

  // Orders with batches → use batch-level cards
  const ordersWithBatches   = orders.filter((o) => (o.batches ?? []).length > 0);
  // Legacy orders (no batches) that are still active → use order-level cards
  const legacyActiveOrders  = orders.filter(
    (o) => (o.batches ?? []).length === 0 && ACTIVE_ORDER_STATUSES.includes(o.status),
  );

  // Flatten batches across all batched orders
  const allBatches = ordersWithBatches.flatMap((order) =>
    (order.batches ?? []).map((batch) => ({
      ...batch,
      tableNumber: order.tableNumber,
      orderType: order.orderType,
      customerName: order.customerName,
      orderId: order.id,
      orderStatus: order.status,
    })),
  );

  const activeBatches = allBatches
    .filter((b) => ACTIVE_BATCH_STATUSES.includes(b.status))
    .sort((a, b) => BATCH_PRIORITY[a.status] - BATCH_PRIORITY[b.status]);

  const cancelableBatchIds = new Set<string>();
  const cancelableOrderIds = new Set<string>();
  if (permissions.canCancelOrder) {
    for (const batch of activeBatches) {
      if (
        ORDER_TRANSITIONS[batch.orderStatus].includes('cancelled') &&
        !cancelableOrderIds.has(batch.orderId)
      ) {
        cancelableBatchIds.add(batch.id);
        cancelableOrderIds.add(batch.orderId);
      }
    }
  }

  const doneBatches = allBatches
    .filter((b) => DONE_BATCH_STATUSES.includes(b.status))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  const totalActive = activeBatches.length + legacyActiveOrders.length;

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Kitchen Display System</h1>
          <p className="text-sm text-gray-500">
            {totalActive} active{doneBatches.length > 0 && ` · ${doneBatches.length} completed`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Order type filter tabs */}
          <div className="flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 text-sm">
            {(['ALL', 'DINE_IN', 'TAKEAWAY'] as const).map((type) => (
              <button
                key={type}
                onClick={() => setOrderTypeFilter(type)}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${
                  orderTypeFilter === type
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {type === 'ALL' ? 'All' : type === 'DINE_IN' ? 'Dine-in' : 'Takeaway'}
              </button>
            ))}
          </div>
          {doneBatches.length > 0 && (
            <button
              onClick={() => setShowDone((v) => !v)}
              className="text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors"
            >
              {showDone ? 'Hide' : 'Show'} completed
            </button>
          )}
        </div>
      </div>

      {error && <ErrorMessage error={error} />}

      {/* Active section */}
      {totalActive === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 py-20 text-center">
          <p className="text-base font-medium text-gray-400">No active orders</p>
          <p className="mt-1 text-sm text-gray-400">New orders will appear here as soon as they are placed</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {/* Batch-tracked cards sorted by priority */}
          {activeBatches.map((batch) => (
            <BatchCard
              key={batch.id}
              batch={batch}
              tableNumber={batch.tableNumber ?? undefined}
              orderType={batch.orderType}
              customerName={batch.customerName}
              orderId={batch.orderId}
              orderStatus={batch.orderStatus}
              restaurantId={restaurantId}
              canCancelOrder={permissions.canCancelOrder}
              showCancelOrder={cancelableBatchIds.has(batch.id)}
            />
          ))}
          {/* Legacy orders without batches */}
          {legacyActiveOrders.map((order) => (
            <LegacyCard
              key={order.id}
              order={order}
              restaurantId={restaurantId}
              canCancelOrder={permissions.canCancelOrder}
            />
          ))}
        </div>
      )}

      {/* Completed section (collapsible) */}
      {showDone && doneBatches.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex-1 border-t border-gray-200" />
            <span className="flex-shrink-0 text-xs font-semibold uppercase tracking-wide text-gray-400">Completed</span>
            <div className="flex-1 border-t border-gray-200" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {doneBatches.map((batch) => (
              <BatchCard
                key={batch.id}
                batch={batch}
                tableNumber={batch.tableNumber ?? undefined}
                orderType={batch.orderType}
                customerName={batch.customerName}
                orderId={batch.orderId}
                orderStatus={batch.orderStatus}
                restaurantId={restaurantId}
                canCancelOrder={permissions.canCancelOrder}
                showCancelOrder={false}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
