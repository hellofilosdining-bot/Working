'use client';
import { useState } from 'react';
import { formatDistanceToNow, format } from 'date-fns';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useNotifications, useMarkRead, useMarkAllRead } from '@/hooks/useNotifications';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { PageSpinner } from '@/components/ui/Spinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import type { NotificationType } from '@/lib/types';

const TYPE_LABEL: Record<NotificationType, string> = {
  salary_due:     'Due Today',
  salary_overdue: 'Overdue',
  salary_paid:    'Paid',
  new_order:      'New order',
  order_confirmed: 'Order confirmed',
  dish_ready:      'Dish ready',
};

const TYPE_VARIANT: Record<NotificationType, 'yellow' | 'red' | 'green' | 'blue'> = {
  salary_due:     'yellow',
  salary_overdue: 'red',
  salary_paid:    'green',
  new_order:      'yellow',
  order_confirmed: 'blue',
  dish_ready:      'green',
};

const TYPE_ICON: Record<NotificationType, string> = {
  salary_due:     '🔔',
  salary_overdue: '⚠️',
  salary_paid:    '✅',
  new_order:      '🍽️',
  order_confirmed: '✅',
  dish_ready:      '🍽️',
};

const LIMIT = 20;

export default function NotificationsPage() {
  const { restaurantId } = useRestaurantContext();
  const [offset, setOffset] = useState(0);

  const { data, isLoading, error } = useNotifications({ restaurantId, limit: LIMIT, offset });
  const markRead    = useMarkRead();
  const markAllRead = useMarkAllRead();

  const notifications = data?.notifications ?? [];
  const total         = data?.total ?? 0;

  const unread = notifications.filter((n) => !n.isRead).length;

  if (isLoading) return <PageSpinner />;

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5 max-w-2xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Notifications</h1>
          <p className="text-sm text-gray-500">{total} total{unread > 0 ? `, ${unread} unread` : ''}</p>
        </div>
        {unread > 0 && (
          <Button
            variant="ghost"
            size="sm"
            loading={markAllRead.isPending}
            onClick={() => markAllRead.mutate(restaurantId)}
          >
            Mark all as read
          </Button>
        )}
      </div>

      {error && <ErrorMessage error={error} />}

      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden divide-y divide-gray-100">
        {notifications.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-3xl mb-2">🔔</p>
            <p className="text-gray-400 text-sm">No notifications yet.</p>
          </div>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`flex gap-4 px-5 py-4 ${!n.isRead ? 'bg-blue-50/50' : ''}`}
            >
              <span className="text-xl leading-none mt-0.5 flex-shrink-0">{TYPE_ICON[n.type]}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <p className={`text-sm leading-snug ${!n.isRead ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>
                    {n.title}
                  </p>
                  <Badge variant={TYPE_VARIANT[n.type]} className="flex-shrink-0">
                    {TYPE_LABEL[n.type]}
                  </Badge>
                </div>
                <p className="text-sm text-gray-500 mt-1">{n.message}</p>
                <p className="text-xs text-gray-400 mt-1.5" title={format(new Date(n.createdAt), 'PPpp')}>
                  {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                </p>
              </div>
              {!n.isRead && (
                <button
                  onClick={() => markRead.mutate(n.id)}
                  disabled={markRead.isPending}
                  className="flex-shrink-0 mt-1 text-xs text-blue-600 hover:text-blue-800 font-medium"
                >
                  Mark read
                </button>
              )}
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      {total > LIMIT && (
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            disabled={offset === 0}
            onClick={() => setOffset((o) => Math.max(0, o - LIMIT))}
          >
            Previous
          </Button>
          <span className="text-sm text-gray-500">
            {offset + 1}–{Math.min(offset + LIMIT, total)} of {total}
          </span>
          <Button
            variant="ghost"
            size="sm"
            disabled={offset + LIMIT >= total}
            onClick={() => setOffset((o) => o + LIMIT)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}