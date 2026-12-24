'use client';
import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useUnreadCount, useNotifications, useMarkRead, useMarkAllRead, useNewNotificationToast } from '@/hooks/useNotifications';
import { useSocketStatus } from '@/hooks/useSocketStatus';
import { enableNotificationSound, playNotificationSound } from '@/lib/notificationSound';
import type { Notification, NotificationType } from '@/lib/types';

const TYPE_ICON: Record<NotificationType, string> = {
  salary_due:     '🔔',
  salary_overdue: '⚠️',
  salary_paid:    '✅',
  new_order:      '🍽️',
  order_confirmed: '✅',
  dish_ready:      '🍽️',
};

function NotificationItem({ n, onRead }: { n: Notification; onRead: (id: string) => void }) {
  return (
    <div
      className={`flex gap-3 px-4 py-3 hover:bg-gray-50 cursor-pointer transition-colors ${!n.isRead ? 'bg-blue-50/60' : ''}`}
      onClick={() => { if (!n.isRead) onRead(n.id); }}
    >
      <span className="text-lg leading-none mt-0.5 flex-shrink-0">{TYPE_ICON[n.type]}</span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm leading-snug ${!n.isRead ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>
          {n.title}
        </p>
        <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{n.message}</p>
        <p className="text-xs text-gray-400 mt-1">
          {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
        </p>
      </div>
      {!n.isRead && (
        <span className="mt-1.5 h-2 w-2 rounded-full bg-blue-500 flex-shrink-0" />
      )}
    </div>
  );
}

const STATUS_CONFIG = {
  connected:    { dot: 'bg-green-400',  label: 'Realtime connected',    title: 'Realtime sync active' },
  reconnecting: { dot: 'bg-yellow-400 animate-pulse', label: 'Reconnecting…', title: 'Realtime reconnecting — changes may be delayed' },
  disconnected: { dot: 'bg-red-400',    label: 'Realtime offline',      title: 'Realtime sync offline — refresh if this persists' },
} as const;

interface HeaderProps {
  onMenuOpen?: () => void;
}

export function Header({ onMenuOpen }: HeaderProps) {
  const { restaurantId } = useRestaurantContext();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const socketStatus = useSocketStatus();

  const { data: unreadData } = useUnreadCount(restaurantId);
  const unreadCount = unreadData?.count ?? 0;

  const { data: notifData } = useNotifications({ restaurantId, limit: 8 });
  const preview = notifData?.notifications ?? [];

  const markRead    = useMarkRead();
  const markAllRead = useMarkAllRead();

  useNewNotificationToast(restaurantId);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleMarkRead = (id: string) => {
    markRead.mutate(id);
  };

  const handleMarkAll = () => {
    markAllRead.mutate(restaurantId);
  };

  const handleTestSound = async () => {
    try {
      await enableNotificationSound();
      await playNotificationSound();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not play notification sound.');
    }
  };

  return (
    <header className="flex-shrink-0 flex items-center justify-between gap-3 px-4 py-3 bg-white border-b border-gray-100">
      {/* Hamburger — mobile only */}
      <button
        onClick={onMenuOpen}
        className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors lg:hidden"
        aria-label="Open navigation"
      >
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {/* Right side — status + notifications */}
      <div className="flex items-center gap-3 ml-auto">

      {/* Realtime connection status pill */}
      {socketStatus !== 'connected' && (
        <div
          className="flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-600 shadow-sm"
          title={STATUS_CONFIG[socketStatus].title}
          aria-label={STATUS_CONFIG[socketStatus].title}
        >
          <span className={`h-2 w-2 rounded-full flex-shrink-0 ${STATUS_CONFIG[socketStatus].dot}`} />
          {STATUS_CONFIG[socketStatus].label}
        </div>
      )}

      {/* Bell button */}
      <div className="relative" ref={dropdownRef}>
        <button
          onClick={() => setDropdownOpen((v) => !v)}
          className="relative flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
          aria-label="Notifications"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
              d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {/* Dropdown */}
        {dropdownOpen && (
          <div className="absolute right-0 top-full z-50 mt-2 w-80 rounded-xl border border-gray-200 bg-white shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
              <h3 className="text-sm font-semibold text-gray-900">Notifications</h3>
              {unreadCount > 0 && (
                <button
                  onClick={handleMarkAll}
                  className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                >
                  Mark all read
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-gray-50">
              {preview.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-gray-400">No notifications</p>
              ) : (
                preview.map((n) => (
                  <NotificationItem key={n.id} n={n} onRead={handleMarkRead} />
                ))
              )}
            </div>

            <div className="flex items-center justify-between border-t border-gray-100 px-4 py-2.5">
              <button
                type="button"
                onClick={handleTestSound}
                className="text-xs font-medium text-gray-600 hover:text-gray-900"
              >
                🔊 Test sound
              </button>
              <Link
                href="/notifications"
                className="text-xs font-medium text-blue-600 hover:text-blue-800"
                onClick={() => setDropdownOpen(false)}
              >
                View all notifications →
              </Link>
            </div>
          </div>
        )}
      </div>
      </div>
    </header>
  );
}
