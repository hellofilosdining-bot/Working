import type { OrderStatus, PaymentStatus } from '@/lib/types';

type BadgeVariant = 'gray' | 'blue' | 'yellow' | 'green' | 'red' | 'purple' | 'orange';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  gray:   'bg-gray-100 text-gray-700',
  blue:   'bg-blue-100 text-blue-700',
  yellow: 'bg-yellow-100 text-yellow-700',
  green:  'bg-green-100 text-green-700',
  red:    'bg-red-100 text-red-700',
  purple: 'bg-purple-100 text-purple-700',
  orange: 'bg-orange-100 text-orange-700',
};

export function Badge({ children, variant = 'gray', className = '' }: BadgeProps) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${variantClasses[variant]} ${className}`}>
      {children}
    </span>
  );
}

const orderStatusVariant: Record<Exclude<OrderStatus, 'pending'>, BadgeVariant> = {
  confirmed: 'blue',
  preparing: 'orange',
  ready:     'purple',
  delivered: 'green',
  cancelled: 'red',
};

const orderStatusLabel: Record<Exclude<OrderStatus, 'pending'>, string> = {
  confirmed: 'Confirmed',
  preparing: 'Preparing',
  ready:     'Ready',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  if (status === 'pending') return null;
  return <Badge variant={orderStatusVariant[status]}>{orderStatusLabel[status]}</Badge>;
}

const paymentStatusVariant: Record<PaymentStatus, BadgeVariant> = {
  unpaid:   'red',
  paid:     'green',
  refunded: 'gray',
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <Badge variant={paymentStatusVariant[status]}>{status.charAt(0).toUpperCase() + status.slice(1)}</Badge>;
}
