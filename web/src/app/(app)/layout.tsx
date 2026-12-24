'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useMyRestaurants } from '@/hooks/useRestaurant';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { RouteGuard } from '@/components/layout/RouteGuard';
import { PageSpinner } from '@/components/ui/Spinner';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, loading: authLoading, error: authError } = useAuth();
  const { restaurantId, role, setActiveRestaurant } = useRestaurantContext();
  useRealtimeSync();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const openSidebar  = useCallback(() => setSidebarOpen(true),  []);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);

  const { data: restaurants, isLoading: restaurantsLoading } = useMyRestaurants(!!session);
  const roleConfirmed = Boolean(
    restaurants?.some((restaurant) => restaurant.id === restaurantId && restaurant.role === role),
  );

  // Redirect unauthenticated users to login.
  useEffect(() => {
    if (!authLoading && !session) {
      router.push('/login');
    }
  }, [authLoading, session, router]);

  // Sync restaurantId + role from the API — the API is the source of truth.
  // Runs when the user identity or the restaurants list changes.
  // Intentionally does NOT list restaurantId/role as deps to avoid loops.
  useEffect(() => {
    if (!session || !restaurants) return;

    if (restaurants.length === 0) {
      router.push('/onboarding');
      return;
    }

    // Keep the currently-active restaurant if it belongs to this user,
    // otherwise fall back to the first restaurant in their list.
    const match = restaurantId
      ? restaurants.find((r) => r.id === restaurantId)
      : null;
    const target = match ?? restaurants[0];

    setActiveRestaurant(target.id, target.role);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id, restaurants]);

  if (authError) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-50 p-8">
        <div className="max-w-sm text-center">
          <p className="mb-2 text-4xl">🔌</p>
          <h2 className="mb-1 text-lg font-semibold text-gray-900">Authentication unavailable</h2>
          <p className="mb-5 text-sm text-gray-500">{authError}</p>
          <button
            onClick={() => window.location.reload()}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Reload and try again
          </button>
        </div>
      </div>
    );
  }

  if (authLoading || (session && restaurantsLoading && !restaurantId)) {
    return (
      <div className="flex h-screen items-center justify-center">
        <PageSpinner />
      </div>
    );
  }

  if (!session) return null;

  // Don't render role-gated pages until the API confirms this user's membership.
  if (!roleConfirmed || !role) {
    return (
      <div className="flex h-screen items-center justify-center">
        <PageSpinner />
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Mobile backdrop — tapping it closes the sidebar */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}
      <Sidebar isOpen={sidebarOpen} onClose={closeSidebar} />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header onMenuOpen={openSidebar} />
        <main className="min-h-0 flex-1 overflow-y-auto bg-gray-50">
          <RouteGuard>
            {children}
          </RouteGuard>
        </main>
      </div>
    </div>
  );
}
