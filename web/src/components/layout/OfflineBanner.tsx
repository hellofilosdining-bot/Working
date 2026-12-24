'use client';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed inset-x-0 top-0 z-[9999] flex items-center justify-center gap-2 bg-yellow-400 px-4 py-2.5 text-sm font-semibold text-yellow-900 shadow-md"
    >
      <svg
        className="h-4 w-4 flex-shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
        aria-hidden="true"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 5.636a9 9 0 010 12.728M15.536 8.464a5 5 0 010 7.072M4.929 4.929a9 9 0 000 12.728m2.828-2.828a5 5 0 000-7.072M12 12h.01" />
      </svg>
      You&apos;re offline — check your connection. The app will resume automatically when you reconnect.
    </div>
  );
}
