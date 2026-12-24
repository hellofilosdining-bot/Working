'use client';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/context/AuthContext';
import { RestaurantProvider } from '@/context/RestaurantContext';
import { SocketProvider } from '@/context/SocketContext';
import { OfflineBanner } from '@/components/layout/OfflineBanner';
import { ApiResponseError, NetworkError } from '@/lib/api';

// Wire React Query's network state to the browser's online/offline events.
// This makes queries pause automatically when offline and auto-refetch on reconnect.
if (typeof window !== 'undefined') {
  onlineManager.setEventListener((setOnline) => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online',  update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online',  update);
      window.removeEventListener('offline', update);
    };
  });
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error: unknown) => {
          // Never retry if the request was aborted (component unmount, navigation)
          if (error instanceof DOMException && error.name === 'AbortError') return false;
          // Never retry definitive HTTP errors
          if (error instanceof ApiResponseError) return false;
          // Retry network/timeout errors up to 2 times
          if (error instanceof NetworkError) return failureCount < 2;
          // Fallback: check for a status field (legacy)
          if (error && typeof error === 'object' && 'status' in error) {
            const s = (error as { status: number }).status;
            if (s >= 400 && s < 500) return false;
          }
          return failureCount < 2;
        },
        staleTime: 30_000,
        // Keep data in memory for 10 min after last subscriber unmounts —
        // allows navigating back to a page without a refetch while offline.
        gcTime: 10 * 60_000,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(makeQueryClient);
  const [mounted, setMounted] = useState(false);

  // Invalidate all queries when coming back online so stale data refreshes.
  useEffect(() => {
    const refresh = () => {
      if (navigator.onLine) {
        queryClient.invalidateQueries();
      }
    };
    window.addEventListener('online', refresh);
    return () => window.removeEventListener('online', refresh);
  }, [queryClient]);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RestaurantProvider>
          <SocketProvider>
            <OfflineBanner />
            {children}
            {mounted ? <Toaster position="top-right" richColors closeButton /> : null}
          </SocketProvider>
        </RestaurantProvider>
      </AuthProvider>
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
