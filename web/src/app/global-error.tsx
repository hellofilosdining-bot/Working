'use client';
import { useEffect } from 'react';

interface Props {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: Props) {
  useEffect(() => {
    console.error('[GlobalError]', error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex h-screen items-center justify-center bg-gray-50 font-sans text-gray-900">
        <div className="max-w-md rounded-xl border border-gray-200 bg-white p-10 text-center shadow-sm">
          <p className="mb-2 text-4xl">⚠️</p>
          <h1 className="mb-1 text-xl font-bold">Something went wrong</h1>
          <p className="mb-6 text-sm text-gray-500">
            {error.message || 'An unexpected error occurred.'}
          </p>
          <div className="flex justify-center gap-3">
            <button
              onClick={() => window.location.reload()}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Reload page
            </button>
            <button
              onClick={reset}
              className="rounded-md bg-gray-100 px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-200"
            >
              Try again
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
