'use client';
import Link from 'next/link';
import { format } from 'date-fns';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useDashboardSummary } from '@/hooks/useDashboard';
import { useRestaurant } from '@/hooks/useRestaurant';
import { PageSpinner } from '@/components/ui/Spinner';
import { OrderStatusBadge } from '@/components/ui/Badge';
import type { Order } from '@/lib/types';

const money = (amount: number) =>
  `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function StatCard({
  label, value, detail, tone,
}: { label: string; value: string | number; detail: string; tone: string }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className={`absolute inset-x-0 top-0 h-1 ${tone}`} />
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-400">{detail}</p>
    </div>
  );
}

export default function DashboardPage() {
  const { restaurantId } = useRestaurantContext();
  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const from = dayStart.toISOString();
  const to = dayEnd.toISOString();

  const { data: restaurant } = useRestaurant(restaurantId);
  const { data, isLoading, error } = useDashboardSummary(restaurantId, from, to);
  const metrics = data?.metrics;
  const orders = data?.recentOrders ?? [];
  const averageOrder = metrics && metrics.revenueOrderCount > 0
    ? metrics.revenue / metrics.revenueOrderCount
    : 0;

  if (isLoading) return <PageSpinner />;

  return (
    <div className="space-y-6 p-4 md:p-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">Daily overview</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            {restaurant?.name ?? 'Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{format(dayStart, 'EEEE, MMMM d, yyyy')}</p>
        </div>
        <span className="inline-flex w-fit items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Today · live totals
        </span>
      </div>

      {error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Could not load today’s dashboard: {error.message}
        </div>
      ) : (
        <>
          <section aria-label="Today's business metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <StatCard label="Orders" value={metrics?.orderCount ?? 0} detail="Placed today" tone="bg-blue-500" />
            <StatCard label="Revenue" value={money(metrics?.revenue ?? 0)} detail="Payments recorded today" tone="bg-emerald-500" />
            <StatCard label="Costs" value={money(metrics?.operatingCosts ?? 0)} detail="Ledger outflows, excluding refunds" tone="bg-rose-500" />
            <StatCard label="Cancellations" value={metrics?.cancellationCount ?? 0} detail="Order and batch cancellations" tone="bg-amber-500" />
            <StatCard label="Refunds" value={money(metrics?.refunds ?? 0)} detail={`${metrics?.refundCount ?? 0} recorded today`} tone="bg-violet-500" />
            <StatCard label="Average sale" value={money(averageOrder)} detail="Per payment recorded today" tone="bg-cyan-500" />
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="font-semibold text-slate-900">Today’s orders</h2>
                <p className="mt-0.5 text-xs text-slate-500">Most recent orders placed today</p>
              </div>
              <Link href="/orders" className="text-sm font-semibold text-blue-600 hover:text-blue-700">
                View all
              </Link>
            </div>
            {orders.length === 0 ? (
              <p className="px-5 py-12 text-center text-sm text-slate-400">No orders placed today yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {orders.map((order: Order) => (
                  <Link
                    key={order.id}
                    href={`/orders/${order.id}`}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {order.tableNumber ? `Table ${order.tableNumber}` : 'No table'}
                        <span className="ml-2 font-normal text-slate-400">
                          {format(new Date(order.createdAt), 'HH:mm')}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {order.items.length} item{order.items.length === 1 ? '' : 's'} · {order.paymentStatus}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <OrderStatusBadge status={order.status} />
                      <span className="text-sm font-bold text-slate-800">{money(Number(order.total))}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Quick actions">
            {[
              { href: '/orders', label: 'New Order', icon: '+', color: 'bg-blue-600 text-white hover:bg-blue-700' },
              { href: '/inventory', label: 'Stock Levels', icon: '≡', color: 'bg-slate-100 text-slate-700 hover:bg-slate-200' },
              { href: '/closing', label: 'Daily Close', icon: '✓', color: 'bg-slate-100 text-slate-700 hover:bg-slate-200' },
              { href: '/reports', label: 'Business Reports', icon: '▤', color: 'bg-slate-100 text-slate-700 hover:bg-slate-200' },
            ].map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className={`flex items-center gap-3 rounded-xl px-4 py-4 text-sm font-semibold transition-colors ${action.color}`}
              >
                <span className="text-lg">{action.icon}</span>
                {action.label}
              </Link>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
