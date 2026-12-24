'use client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { useUpdateOrderStatus, useUpdatePaymentStatus } from '@/hooks/useOrders';
import { usePermissions } from '@/hooks/usePermissions';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { getAllowedStatusTransitions } from '@/lib/permissions';
import { PAYMENT_TRANSITIONS } from '@/lib/types';
import type { Order, OrderStatus, PaymentStatus } from '@/lib/types';

const statusLabels: Record<OrderStatus, string> = {
  pending:   'Confirm & Start Cooking',
  confirmed: 'Start Preparing',
  preparing: 'Mark Ready',
  ready:     '',
  delivered: '',
  cancelled: '',
};

const paymentActionLabel: Record<PaymentStatus, string> = {
  unpaid:   'Mark Paid',
  paid:     'Refund',
  refunded: '',
};

interface Props {
  order: Order;
  restaurantId: string;
}

export function OrderStatusActions({ order, restaurantId }: Props) {
  const statusMutation  = useUpdateOrderStatus(restaurantId);
  const paymentMutation = useUpdatePaymentStatus(restaurantId);
  const perms = usePermissions();
  const { role } = useRestaurantContext();

  const allowedNextStatuses = getAllowedStatusTransitions(order.status, role);
  const nextPayments = PAYMENT_TRANSITIONS[order.paymentStatus];

  const doStatusUpdate = async (status: OrderStatus) => {
    try {
      await statusMutation.mutateAsync({ orderId: order.id, status });
      toast.success(`Order ${status}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const doPaymentUpdate = async (paymentStatus: PaymentStatus) => {
    try {
      await paymentMutation.mutateAsync({ orderId: order.id, paymentStatus });
      toast.success(`Payment ${paymentStatus}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment update failed');
    }
  };

  const hasActions = allowedNextStatuses.length > 0 ||
    (perms.canUpdatePayment && order.status !== 'cancelled' && nextPayments.length > 0);

  if (!perms.canUpdateOrderStatus && !perms.canUpdatePayment) {
    return <p className="text-sm text-gray-400">Your role cannot update this order.</p>;
  }

  if (!hasActions) {
    return <p className="text-sm text-gray-400">No actions available for this order.</p>;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {allowedNextStatuses.map((s) => (
        <Button
          key={s}
          variant={s === 'cancelled' ? 'danger' : 'primary'}
          size="sm"
          loading={statusMutation.isPending}
          onClick={() => doStatusUpdate(s)}
        >
          {s === 'cancelled' ? 'Cancel Order' : statusLabels[order.status]}
        </Button>
      ))}

      {perms.canUpdatePayment && order.status !== 'cancelled' &&
        nextPayments.map((p) => (
          <Button
            key={p}
            variant={p === 'refunded' ? 'danger' : 'secondary'}
            size="sm"
            loading={paymentMutation.isPending}
            onClick={() => doPaymentUpdate(p)}
          >
            {paymentActionLabel[order.paymentStatus]}
          </Button>
        ))}
    </div>
  );
}
