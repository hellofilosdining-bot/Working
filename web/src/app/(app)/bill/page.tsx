'use client';
import { useState } from 'react';
import { format, formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useOrders, useUpdatePaymentStatus } from '@/hooks/useOrders';
import { usePermissions } from '@/hooks/usePermissions';
import { BillModal } from '@/components/billing/BillModal';
import { PageSpinner } from '@/components/ui/Spinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { ApiResponseError, get, rPath } from '@/lib/api';
import type { Order, OrdersListResponse, PaymentStatus, OrderStatus } from '@/lib/types';

// ── Constants ─────────────────────────────────────────────────────────────────

const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending:   '',
  confirmed: 'Confirmed',
  preparing: 'In Kitchen',
  ready:     'Ready',
  delivered: 'Served',
  cancelled: 'Cancelled',
};

const ORDER_STATUS_COLOR: Record<OrderStatus, string> = {
  pending:   'bg-yellow-100 text-yellow-800 border-yellow-300',
  confirmed: 'bg-blue-100  text-blue-800  border-blue-300',
  preparing: 'bg-orange-100 text-orange-800 border-orange-300',
  ready:     'bg-green-100 text-green-700 border-green-300',
  delivered: 'bg-gray-100  text-gray-600  border-gray-200',
  cancelled: 'bg-red-50    text-red-500   border-red-200',
};

const PAYMENT_COLOR: Record<PaymentStatus, string> = {
  unpaid:   'bg-red-50 text-red-600 border-red-200',
  paid:     'bg-emerald-50 text-emerald-700 border-emerald-200',
  refunded: 'bg-purple-50 text-purple-600 border-purple-200',
};

type FilterTab = 'all' | 'unpaid' | 'paid';

async function fetchAllOrders(restaurantId: string, paymentStatus: 'paid' | 'unpaid') {
  const limit = 100;
  const orders: Order[] = [];
  let offset = 0;
  let total = 0;

  do {
    const qs = new URLSearchParams({
      paymentStatus,
      limit: String(limit),
      offset: String(offset),
    });
    const page = await get<OrdersListResponse>(
      rPath(restaurantId, `/orders?${qs}`),
    );
    orders.push(...page.orders);
    total = page.total;
    offset += page.orders.length;
    if (page.orders.length === 0 && offset < total) {
      throw new Error('Could not load all bills. Please retry.');
    }
  } while (offset < total);

  return orders;
}

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

// ── Order Bill Card ─────────────────────────────────────────────────────────────

interface OrderBillCardProps {
  order: Order;
  currency: string;
  restaurantId: string;
  onViewBill: (order: Order) => void;
}

function OrderBillCard({ order, currency, restaurantId, onViewBill }: OrderBillCardProps) {
  const paymentMutation = useUpdatePaymentStatus(restaurantId);
  const perms = usePermissions();

  const handleMarkPaid = async () => {
    try {
      await paymentMutation.mutateAsync({ orderId: order.id, paymentStatus: 'paid' });
      toast.success(`Order for Table ${order.tableNumber} marked as paid`);
    } catch (err) {
      toast.error(err instanceof ApiResponseError ? err.message : 'Payment update failed');
    }
  };

  const isPaid = order.paymentStatus === 'paid';
  const isCancelled = order.status === 'cancelled';
  const batches = order.batches ?? [];
  const batchedItemIds = new Set(batches.flatMap((batch) => batch.items.map((item) => item.id)));
  const hasUnbatchedItems = order.items.some((item) => !batchedItemIds.has(item.id));
  const allBatchesReady = batches.length > 0
    && !hasUnbatchedItems
    && batches.every((batch) => ['ready', 'delivered', 'cancelled'].includes(batch.status))
    && batches.some((batch) => ['ready', 'delivered'].includes(batch.status));
  const kitchenReady = batches.length > 0
    ? allBatchesReady || order.status === 'delivered'
    : ['ready', 'delivered'].includes(order.status);
  const isReadyForBill = kitchenReady && !isPaid && !isCancelled;
  const isActive = !kitchenReady && !isCancelled && !isPaid;
  const statusToDisplay: OrderStatus = kitchenReady ? 'ready' : order.status;

  const ringClass = isReadyForBill
    ? 'ring-2 ring-amber-400 border-amber-300 shadow-md'
    : isActive
    ? 'ring-1 ring-blue-200 border-blue-200 shadow-sm'
    : 'border-gray-200 shadow-sm opacity-90';

  const canMarkPaid = perms.canUpdatePayment && isReadyForBill;
  const whyCannotMarkPaid = !kitchenReady ? 'Wait for all kitchen batches to be ready' : '';

  return (
    <div className={`bg-white rounded-xl border flex flex-col transition-shadow hover:shadow-md ${ringClass}`}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <div>
          <p className="text-lg font-bold text-gray-900">Table {order.tableNumber}</p>
          <p className="text-xs text-gray-400">
            {formatDistanceToNow(new Date(order.createdAt), { addSuffix: true })}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          {statusToDisplay !== 'pending' && (
            <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ORDER_STATUS_COLOR[statusToDisplay]}`}>
              {ORDER_STATUS_LABEL[statusToDisplay]}
            </span>
          )}
          <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${PAYMENT_COLOR[order.paymentStatus]}`}>
            {order.paymentStatus}
          </span>
        </div>
      </div>

      {/* Details */}
      <div className="flex-1 px-4 py-3">
        <div className="flex justify-between items-center mb-1">
          <span className="text-xs text-gray-500 font-mono">ID: {order.id.slice(0, 8).toUpperCase()}</span>
          <span className="text-xs text-gray-400">{order.items.length} item{order.items.length !== 1 ? 's' : ''}</span>
        </div>
        <div className="flex justify-between items-center mt-2 pt-2 border-t border-gray-50">
          <span className="text-sm text-gray-500 font-medium">Total:</span>
          <span className="text-lg font-bold text-gray-900">
            {currency}{parseFloat(order.total).toFixed(2)}
          </span>
        </div>
      </div>

      {/* Actions */}
      <div className="px-4 pb-4 pt-1 flex gap-2">
        {perms.canGenerateBill && (
          <button
            onClick={() => onViewBill(order)}
            className="flex-1 rounded-lg border border-gray-200 bg-white py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
          >
            🧾 View Bill
          </button>
        )}
        {!isPaid && !isCancelled && (
          <button
            onClick={handleMarkPaid}
            disabled={paymentMutation.isPending || !canMarkPaid}
            title={whyCannotMarkPaid}
            className={`flex-1 rounded-lg py-3 text-sm font-semibold text-white transition-colors
              ${canMarkPaid
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-gray-300 cursor-not-allowed text-gray-500'}`}
          >
            {paymentMutation.isPending ? 'Saving…' : '✓ Mark Paid'}
          </button>
        )}
        {isPaid && (
          <div className="flex-1 rounded-lg py-3 text-center text-sm font-medium text-emerald-600 bg-emerald-50">
            ✓ Fully Paid
          </div>
        )}
      </div>
    </div>
  );
}

// ── Bill Tables Page ──────────────────────────────────────────────────────────

export default function BillTablesPage() {
  const { restaurantId, role } = useRestaurantContext();
  const perms = usePermissions();
  const [filter, setFilter] = useState<FilterTab>('unpaid');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Grab all non-cancelled orders (paid + unpaid)
  const { data: unpaidData, isLoading: unpaidLoading, error } = useOrders(restaurantId, {
    paymentStatus: 'unpaid',
    limit: 100,
  });
  const { data: paidData, isLoading: paidLoading } = useOrders(restaurantId, {
    paymentStatus: 'paid',
    limit: 100,
  });

  const isLoading = unpaidLoading || paidLoading;

  if (isLoading) return <PageSpinner />;

  const currency = '₹';

  const allOrders = [
    ...(unpaidData?.orders ?? []),
    ...(paidData?.orders ?? []),
  ].filter((o) => o.status !== 'cancelled' && o.tableNumber);

  // Sort orders by most recent first
  allOrders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  // Filter by tab
  const filteredOrders = allOrders.filter((o) => {
    if (filter === 'unpaid') return o.paymentStatus === 'unpaid';
    if (filter === 'paid')   return o.paymentStatus === 'paid';
    return true;
  });

  const unpaidCount = allOrders.filter((order) => order.paymentStatus === 'unpaid').length;
  const paidCount   = allOrders.filter((order) => order.paymentStatus === 'paid').length;

  const handleExportBills = async () => {
    if (role !== 'owner' || isExporting) return;
    setIsExporting(true);

    try {
      const [unpaidOrders, paidOrders] = await Promise.all([
        fetchAllOrders(restaurantId, 'unpaid'),
        fetchAllOrders(restaurantId, 'paid'),
      ]);
      const orders = [...unpaidOrders, ...paidOrders]
        .filter((order) => order.status !== 'cancelled')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const rows = [
        ['Sr. Number', 'Date', 'Bill Amount', 'Paid or Unpaid'],
        ...orders.map((order, index) => [
          String(index + 1),
          format(new Date(order.billGeneratedAt ?? order.createdAt), 'dd/MM/yyyy'),
          Number(order.total).toFixed(2),
          order.paymentStatus === 'paid' ? 'Paid' : 'Unpaid',
        ]),
      ];
      const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `bills-${format(new Date(), 'yyyy-MM-dd')}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(err instanceof ApiResponseError ? err.message : 'Bill export failed');
    } finally {
      setIsExporting(false);
    }
  };

  if (!perms.canGenerateBill) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="text-center">
          <p className="text-4xl mb-3">🔒</p>
          <p className="text-lg font-semibold text-gray-700">Access Restricted</p>
          <p className="text-sm text-gray-400 mt-1">Only managers and owners can access billing.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Bill Tables</h1>
          <p className="text-sm text-gray-500">
            {unpaidCount} unpaid · {paidCount} paid today
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {role === 'owner' && (
            <button
              onClick={handleExportBills}
              disabled={isExporting}
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 disabled:cursor-wait disabled:opacity-60"
            >
              {isExporting ? 'Preparing export…' : 'Download bills (Excel CSV)'}
            </button>
          )}
          {/* Filter tabs */}
          <div className="flex rounded-lg border border-gray-200 bg-gray-50 p-1 gap-1">
            {(['unpaid', 'all', 'paid'] as FilterTab[]).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={[
                  'rounded-md px-3 py-1.5 text-sm font-medium capitalize transition-colors',
                  filter === tab
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700',
                ].join(' ')}
              >
                {tab}
                {tab === 'unpaid' && unpaidCount > 0 && (
                  <span className="ml-1.5 rounded-full bg-red-100 px-1.5 py-0.5 text-xs font-semibold text-red-600">
                    {unpaidCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <ErrorMessage error={error} />}

      {/* Grid */}
      {filteredOrders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 py-24 text-center">
          <p className="text-4xl mb-3">🧾</p>
          <p className="text-base font-medium text-gray-400">No tables found</p>
          <p className="mt-1 text-sm text-gray-400">
            {filter === 'unpaid' ? 'All tables are settled!' : 'No orders with table numbers yet.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredOrders.map((order) => (
            <OrderBillCard
              key={order.id}
              order={order}
              currency={currency}
              restaurantId={restaurantId}
              onViewBill={(o) => setSelectedOrder(o)}
            />
          ))}
        </div>
      )}

      {/* Bill Modal */}
      {selectedOrder && (
        <BillModal
          order={selectedOrder}
          restaurantId={restaurantId}
          open={!!selectedOrder}
          onClose={() => setSelectedOrder(null)}
        />
      )}
    </div>
  );
}
