'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useGenerateBill, useUpdatePaymentStatus } from '@/hooks/useOrders';
import { useRestaurant } from '@/hooks/useRestaurant';
import { usePermissions } from '@/hooks/usePermissions';
import { PaymentStatusBadge, OrderStatusBadge } from '@/components/ui/Badge';
import type { Order } from '@/lib/types';

interface Props {
  order: Order;
  restaurantId: string;
  open: boolean;
  onClose: () => void;
}

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
});

export function BillModal({ order, restaurantId, open, onClose }: Props) {
  const billRef = useRef<HTMLDivElement>(null);
  const [generatedOrderState, setGeneratedOrderState] = useState<{ orderId: string; order: Order } | null>(null);
  const [discountInputState, setDiscountInputState] = useState<{ orderId: string; value: string } | null>(null);
  const generatedOrder = generatedOrderState?.orderId === order.id
    && new Date(generatedOrderState.order.updatedAt) >= new Date(order.updatedAt)
    ? generatedOrderState.order
    : null;
  const discountInput = discountInputState?.orderId === order.id
    ? discountInputState.value
    : order.isOwnerTable ? '100' : order.discountPercent ?? '0';
  const displayOrder = generatedOrder ?? order;
  const { data: restaurant } = useRestaurant(restaurantId);
  const billMutation = useGenerateBill(restaurantId);
  const paymentMutation = useUpdatePaymentStatus(restaurantId);
  const perms = usePermissions();
  const { role } = useRestaurantContext();
  const receiptDetailsComplete = Boolean(
    restaurant?.name.trim() && restaurant?.address?.trim() && restaurant?.phone?.trim(),
  );

  const subtotal = Number.parseFloat(displayOrder.subtotal);
  const parsedDiscount = Number(discountInput);
  const discountPercent = displayOrder.isOwnerTable
    ? 100
    : Number.isFinite(parsedDiscount) ? Math.min(100, Math.max(0, parsedDiscount)) : 0;
  const calculatedDiscountAmount = Math.round(subtotal * discountPercent) / 100;
  const discountedSubtotal = subtotal - calculatedDiscountAmount;
  const taxRate = Number.parseFloat(restaurant?.taxRate ?? '0.05');
  const taxInclusive = restaurant?.taxInclusive ?? false;
  const calculatedTax = taxInclusive
    ? Math.round((discountedSubtotal - discountedSubtotal / (1 + taxRate)) * 100) / 100
    : Math.round(discountedSubtotal * taxRate * 100) / 100;
  const savedDiscountMatches = Boolean(
    displayOrder.billGeneratedAt && Number.parseFloat(displayOrder.discountPercent ?? '0') === discountPercent,
  );
  const discountAmount = savedDiscountMatches
    ? Number.parseFloat(displayOrder.discountAmount)
    : calculatedDiscountAmount;
  const tax = savedDiscountMatches ? Number.parseFloat(displayOrder.tax) : calculatedTax;
  const total = savedDiscountMatches
    ? Number.parseFloat(displayOrder.total)
    : taxInclusive ? discountedSubtotal : discountedSubtotal + tax;
  const sgst = Math.round(tax / 2 * 100) / 100;
  const cgst = tax - sgst;
  const discountNeedsGeneration = (discountPercent > 0 || Boolean(displayOrder.billGeneratedAt))
    && !savedDiscountMatches;

  const handlePrint = () => {
    if (!receiptDetailsComplete) {
      toast.error('An owner must complete the restaurant name, address, and phone number before printing a bill');
      return;
    }

    const content = billRef.current?.innerHTML;
    if (!content) return;
    const win = window.open('', '_blank', 'width=400,height=700');
    if (!win) return;
    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <title></title>
          <style>
            @media print {
              @page { size: 80mm; margin: 0mm; }
              * {
                box-sizing: border-box;
                margin: 0;
                padding: 0;
                color: #000000 !important;
                opacity: 1 !important;
                filter: none !important;
                text-shadow: none !important;
                box-shadow: none !important;
                background: transparent !important;
              }
              html, body { width: 80mm; margin: 0; padding: 0; }
              body {
                margin: 0;
                padding: 3mm;
                font-family: Arial, Helvetica, sans-serif;
                font-size: 12px;
                font-weight: 600;
                line-height: 1.35;
              }
              body > div {
                width: 72mm;
                max-width: 72mm;
                box-sizing: border-box;
                margin: 0 auto;
                overflow-x: hidden;
                break-inside: avoid;
                page-break-inside: avoid;
              }
              .center { text-align: center; }
              .center > p { margin: 2px 0; font-size: 12px; font-weight: 600; line-height: 1.3; }
              .center > p:first-child { font-size: 14px; font-weight: 700; }
              .bold { font-weight: 700; }
              .divider { border-top: 1px dashed #000000; margin: 6px 0; }
              .row, .total-row {
                display: flex;
                width: 100%;
                max-width: 100%;
                min-width: 0;
                justify-content: space-between;
                gap: 4px;
                padding: 2px 0;
                font-size: 12px;
                font-weight: 600;
                line-height: 1.35;
                break-inside: avoid;
                page-break-inside: avoid;
              }
              .receipt-items-heading { font-size: 11px; font-weight: 700; }
              .row > span:first-child { min-width: 0; flex: 1 1 auto; overflow-wrap: anywhere; }
              .row > span:last-child, .total-row > span:last-child {
                flex: 0 0 auto;
                text-align: right;
                white-space: nowrap;
                font-weight: 600;
              }
              .receipt-item-quantity { font-size: 12px; font-weight: 500; }
              .receipt-item-notes { display: block; font-size: 11px; font-weight: 500; line-height: 1.3; }
              .total-row {
                padding: 4px 0;
                border-top: 1px solid #000000;
                font-size: 15px;
                font-weight: 700;
                line-height: 1.3;
              }
              .footer { text-align: center; margin-top: 12px; font-size: 11px; font-weight: 600; }
            }
          </style>
        </head>
        <body>${content}</body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => { win.print(); win.close(); }, 500);
  };

  const handleMarkPaid = async () => {
    if (discountNeedsGeneration) {
      toast.error('Generate the bill to save the discount before marking it paid');
      return;
    }
    try {
      await paymentMutation.mutateAsync({ orderId: order.id, paymentStatus: 'paid' });
      toast.success('Order marked as paid');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment update failed');
    }
  };

  const handleGenerateBill = async () => {
    try {
      const generated = await billMutation.mutateAsync({ orderId: order.id, discountPercent });
      setGeneratedOrderState({ orderId: order.id, order: generated });
      setDiscountInputState({ orderId: order.id, value: generated.discountPercent });
      toast.success(order.isOwnerTable ? 'Owner bill generated and settled' : 'Bill generated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bill generation failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Bill / Receipt" size="md">
      <div className="space-y-4">
        {/* Bill content — used for both display and printing */}
        {receiptDetailsComplete && (
          <div
            ref={billRef}
            className="rounded-lg border border-gray-200 bg-white p-5 font-mono text-sm"
          >
            {/* Header */}
            <div className="center text-center mb-4">
              <p className="bold font-bold text-base">{restaurant?.name ?? 'Restaurant'}</p>
              {restaurant?.address?.trim() && <p className="text-xs text-gray-500">{restaurant.address}</p>}
              {restaurant?.phone?.trim() && <p className="text-xs text-gray-500">{restaurant.phone}</p>}
              {restaurant?.gstNumber?.trim() && <p className="text-xs text-gray-500">GSTIN: {restaurant.gstNumber}</p>}
              <div className="divider border-t border-dashed border-gray-300 my-3" />
              <p className="text-xs text-gray-500">
                {format(new Date(displayOrder.createdAt), 'MMM d, yyyy · HH:mm')}
              </p>
              <p className="text-xs text-gray-500">
                Order: <span className="font-mono">{displayOrder.id.slice(0, 8).toUpperCase()}</span>
                {displayOrder.tableNumber && ` · Table ${displayOrder.tableNumber}`}
              </p>
            </div>

            <div className="divider border-t border-dashed border-gray-300 my-3" />

            {/* Items */}
            <div className="space-y-1 mb-3">
              <div className="row receipt-items-heading flex justify-between text-xs font-semibold text-gray-400 uppercase tracking-wide">
                <span>Item</span>
                <span>Amount</span>
              </div>
              {displayOrder.items.map((item) => (
                <div key={item.id} className="row flex justify-between text-sm">
                  <span className="flex-1">
                    {item.name}
                    <span className="receipt-item-quantity text-gray-500"> ×{item.quantity}</span>
                    {item.notes && <span className="receipt-item-notes block text-xs text-gray-400">{item.notes}</span>}
                  </span>
                  <span className="font-medium">{INR_FORMATTER.format(Number.parseFloat(item.subtotal))}</span>
                </div>
              ))}
            </div>

            <div className="divider border-t border-dashed border-gray-300 my-3" />

            {/* Totals */}
            <div className="space-y-1">
              <div className="row flex justify-between text-sm">
                <span className="text-gray-600">Subtotal</span>
                <span>{INR_FORMATTER.format(subtotal)}</span>
              </div>
              {discountPercent > 0 && (
                <div className="row flex justify-between text-sm">
                  <span className="text-gray-600">Discount ({discountPercent}%)</span>
                  <span>−{INR_FORMATTER.format(discountAmount)}</span>
                </div>
              )}
              <div className="row flex justify-between text-sm">
                <span className="text-gray-600">
                  SGST ({taxInclusive ? 'included · ' : ''}{(taxRate * 50).toFixed(2)}%)
                </span>
                <span>{INR_FORMATTER.format(sgst)}</span>
              </div>
              <div className="row flex justify-between text-sm">
                <span className="text-gray-600">
                  CGST ({taxInclusive ? 'included · ' : ''}{(taxRate * 50).toFixed(2)}%)
                </span>
                <span>{INR_FORMATTER.format(cgst)}</span>
              </div>
              <div className="total-row flex justify-between text-base font-bold border-t border-gray-200 pt-2 mt-1">
                <span>TOTAL</span>
                <span>{INR_FORMATTER.format(total)}</span>
              </div>
            </div>

            <div className="divider border-t border-dashed border-gray-300 my-3" />

            <div className="footer text-center text-xs text-gray-400">
              {displayOrder.notes && <p className="mt-1 italic">{displayOrder.notes}</p>}
              <p className="mt-3">Thank you for dining with us!</p>
            </div>
          </div>
        )}

        {/* Action buttons */}
        {!receiptDetailsComplete && (
          <div role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Restaurant name, address, and phone number are required before a bill can be printed.
            {role === 'owner'
              ? <> <Link href="/settings" className="font-semibold underline">Complete them in Restaurant Settings.</Link></>
              : ' Ask the owner to complete them in Restaurant Settings.'}
          </div>
        )}
        {perms.canUpdatePayment && displayOrder.paymentStatus === 'unpaid' && displayOrder.status !== 'cancelled' && (
          <div className="flex items-end gap-3 rounded-lg border border-gray-200 p-3">
            <label className="flex-1 text-sm font-medium text-gray-700">
              Bill discount (%)
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={discountInput}
                onChange={(event) => setDiscountInputState({ orderId: order.id, value: event.target.value })}
                disabled={displayOrder.isOwnerTable}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-100"
              />
            </label>
            <Button
              variant="secondary"
              size="sm"
              loading={billMutation.isPending}
              disabled={!displayOrder.isOwnerTable && (!Number.isFinite(parsedDiscount) || parsedDiscount < 0 || parsedDiscount > 100)}
              onClick={handleGenerateBill}
            >
              Generate Bill{displayOrder.isOwnerTable ? ' · Settle ₹0' : ''}
            </Button>
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <OrderStatusBadge status={displayOrder.status} />
            <PaymentStatusBadge status={displayOrder.paymentStatus} />
          </div>
          <div className="flex gap-2">
            {perms.canUpdatePayment && displayOrder.paymentStatus === 'unpaid' && displayOrder.status !== 'cancelled' && (
              <Button
                variant="primary"
                size="sm"
                loading={paymentMutation.isPending}
                disabled={discountNeedsGeneration}
                onClick={handleMarkPaid}
              >
                Mark Paid
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={handlePrint}
              disabled={!receiptDetailsComplete || discountNeedsGeneration}
            >
              🖨 Print
            </Button>
            <Button variant="ghost" size="sm" onClick={onClose}>Close</Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
