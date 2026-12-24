import { ApiResponseError } from '@/lib/api';

interface Props {
  error: unknown;
  className?: string;
}

function extractMessage(error: unknown): string {
  if (error instanceof ApiResponseError) return error.message;
  if (error instanceof Error) return error.message;
  return 'An unexpected error occurred';
}

export function ErrorMessage({ error, className = '' }: Props) {
  return (
    <div className={`rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 ${className}`}>
      {extractMessage(error)}
    </div>
  );
}

export function InlineError({ error }: { error: unknown }) {
  if (!error) return null;
  return <p className="mt-1 text-xs text-red-600">{extractMessage(error)}</p>;
}
