'use client';
import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { usePermissions } from '@/hooks/usePermissions';
import { useRestaurantContext } from '@/context/RestaurantContext';
import type { Permissions } from '@/lib/permissions';

// Maps route prefixes to the permission required to access them.
// First match wins.
const ROUTE_PERMISSION_MAP: Array<{
  prefix: string;
  permission: keyof Permissions;
}> = [
  { prefix: '/pos',       permission: 'canCreateOrder' },
  { prefix: '/users',     permission: 'canViewUsers' },
  { prefix: '/closing',   permission: 'canRunClosing' },
  { prefix: '/logs',      permission: 'canViewAuditLogs' },
  { prefix: '/inventory', permission: 'canViewInventory' },
  { prefix: '/menu',      permission: 'canViewMenu' },
  { prefix: '/orders',    permission: 'canViewOrders' },
  { prefix: '/bill',      permission: 'canGenerateBill' },
  { prefix: '/tables',    permission: 'canManageTables' },
];

interface Props {
  children: React.ReactNode;
}

export function RouteGuard({ children }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const perms = usePermissions();
  const { role } = useRestaurantContext();
  const dashboardRedirect = role === 'waiter'
    ? '/notifications'
    : role === 'kitchen'
      ? '/orders'
      : null;

  useEffect(() => {
    if (!role) return; // not loaded yet

    if (pathname === '/' && dashboardRedirect) {
      router.replace(dashboardRedirect);
      return;
    }

    const match = ROUTE_PERMISSION_MAP.find((r) => pathname.startsWith(r.prefix));
    if (match && !perms[match.permission]) {
      router.replace('/');
    }
  }, [pathname, perms, role, dashboardRedirect, router]);

  if (pathname === '/' && dashboardRedirect) return null;

  // Check current route permission synchronously for render
  const match = ROUTE_PERMISSION_MAP.find((r) => pathname.startsWith(r.prefix));
  if (match && role && !perms[match.permission]) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="text-center">
          <p className="text-lg font-semibold text-gray-700">Access Restricted</p>
          <p className="text-sm text-gray-400 mt-1">
            Your role ({role}) does not have access to this section.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
