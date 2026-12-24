'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export default function StaffLoginPage() {
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading]   = useState(false);
  const router   = useRouter();
  const supabase = createClient();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      router.push('/');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Login failed. Check your email and password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-sm">
        {/* Header */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 shadow-lg">
            {/* Fork & knife icon */}
            <svg className="h-7 w-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M12 2v7m0 0a4 4 0 004 4h1v9m-5-13a4 4 0 00-4 4H8v9m4-13V2" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Staff Login</h1>
          <p className="mt-1 text-sm text-gray-500">
            Sign in with the credentials your manager shared with you
          </p>
        </div>

        {/* Login card */}
        <form
          onSubmit={handleLogin}
          className="rounded-2xl bg-white p-6 shadow-sm border border-gray-200 space-y-4"
        >
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="yourname@example.com"
            autoFocus
          />
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            placeholder="••••••••"
          />

          <Button type="submit" loading={loading} className="w-full justify-center" size="lg">
            Sign in
          </Button>
        </form>

        {/* Help text */}
        <p className="mt-5 text-center text-xs text-gray-400">
          Don&apos;t have credentials?{' '}
          <span className="text-gray-500">Ask your restaurant owner or manager.</span>
        </p>
        <p className="mt-2 text-center text-xs text-gray-400">
          Are you an owner?{' '}
          <a href="/login" className="text-blue-600 hover:underline">
            Owner login →
          </a>
        </p>
      </div>
    </div>
  );
}
