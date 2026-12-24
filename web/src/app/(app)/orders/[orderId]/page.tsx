'use client';
import { use, useState } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useOrder } from '@/hooks/useOrders';
import { usePermissions } from '@/hooks/usePermissions';
import { OrderStatusBadge, PaymentStatusBadge } from '@/components/ui/Badge';
import { OrderStatusActions } from '@/components/orders/OrderStatusActions';
import { BillModal } from '@/components/billing/BillModal';
import { Button } from '@/components/ui/Button';
import { PageSpinner } from '@/components/ui/Spinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';

export default function OrderDetailPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = use(params);
  const { restaurantId } = useRestaurantContext();
  const { data: order, isLoading, error } = useOrder(restaurantId, orderId);
  const perms = usePermissions();
  const [billOpen, setBillOpen] = useState(false);

  if (isLoading) return <PageSpinner />;
  if (error) return <div className="p-6"><ErrorMessage error={error} /></div>;
  if (!order) return null;

  const currency = '₹';

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <Link href="/orders" className="text-sm text-gray-400 hover:text-gray-600">← Orders</Link>
      </div>

      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-gray-900">
              {order.orderType === 'TAKEAWAY'
                ? (order.customerName ?? 'Takeaway Order')
                : order.tableNumber ? `Table ${order.tableNumber}` : 'No Table'}
            </h1>
            {order.orderType === 'TAKEAWAY' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-bold text-orange-700">
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" /></svg>
                Takeaway
              </span>
            )}
          </div>
          <p className="text-xs text-gray-400 font-mono mt-1">{order.id}</p>
          <p className="text-sm text-gray-500 mt-1">
            {format(new Date(order.createdAt), 'EEEE, MMM d · HH:mm')}
          </p>
          {order.orderType === 'TAKEAWAY' && order.customerPhone && (
            <p className="text-sm text-gray-500 mt-0.5">📞 {order.customerPhone}</p>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex gap-2">
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={order.paymentStatus} />
          </div>
          {perms.canGenerateBill && (
            <Button variant="secondary" size="sm" onClick={() => setBillOpen(true)}>
              🧾 View Bill
            </Button>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <p className="text-sm font-semibold text-gray-700 mb-3">Actions</p>
        <OrderStatusActions order={order} restaurantId={restaurantId} />
        {order.status === 'cancelled' && (
          <p className="mt-3 text-xs text-gray-400">This order is cancelled. No further actions allowed.</p>
        )}
      </div>

      {/* Items */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-gray-100 px-5 py-4">
          <p className="font-semibold text-gray-900">Items</p>
        </div>
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
            <tr>
              <th className="px-5 py-3 text-left">Item</th>
              <th className="px-5 py-3 text-center">Qty</th>
              <th className="px-5 py-3 text-right">Unit Price</th>
              <th className="px-5 py-3 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {order.items.map((item) => (
              <tr key={item.id}>
                <td className="px-5 py-3">
                  <p className="font-medium text-gray-900">{item.name}</p>
                  {item.notes && <p className="text-xs text-gray-400">{item.notes}</p>}
                </td>
                <td className="px-5 py-3 text-center text-gray-700">{item.quantity}</td>
                <td className="px-5 py-3 text-right text-gray-700">{currency}{parseFloat(item.unitPrice).toFixed(2)}</td>
                <td className="px-5 py-3 text-right font-medium text-gray-900">{currency}{parseFloat(item.subtotal).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="border-t border-gray-100 bg-gray-50 px-5 py-4 space-y-1">
          <div className="flex justify-between text-sm text-gray-600">
            <span>Subtotal</span>
            <span>{currency}{parseFloat(order.subtotal).toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-sm text-gray-600">
            <span>GST</span>
            <span>{currency}{parseFloat(order.tax).toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-base font-bold text-gray-900 border-t border-gray-200 pt-2 mt-2">
            <span>Total</span>
            <span>{currency}{parseFloat(order.total).toFixed(2)}</span>
          </div>
        </div>
      </div>

      {order.notes && (
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold text-gray-700 mb-1">Order Notes</p>
          <p className="text-sm text-gray-600">{order.notes}</p>
        </div>
      )}

      {billOpen && (
        <BillModal
          order={order}
          restaurantId={restaurantId}
          open={billOpen}
          onClose={() => setBillOpen(false)}
        />
      )}
    </div>
  );
}
