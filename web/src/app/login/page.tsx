'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      router.push('/');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600">
            <svg className="h-7 w-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Restaurant OS</h1>
          <p className="mt-1 text-sm text-gray-500">Owner &amp; manager login</p>
        </div>

        <form onSubmit={handleLogin} className="rounded-xl bg-white p-6 shadow-sm border border-gray-200 space-y-4">
          <Input label="Email" type="email" autoComplete="email" value={email}
            onChange={(e) => setEmail(e.target.value)} required placeholder="you@restaurant.com" />
          <Input label="Password" type="password" autoComplete="current-password" value={password}
            onChange={(e) => setPassword(e.target.value)} required placeholder="••••••••" />
          <Button type="submit" loading={loading} className="w-full justify-center" size="lg">
            Sign in
          </Button>
          <p className="text-center text-sm text-gray-500">
            Restaurant owner?{' '}
            <Link href="/signup" className="text-blue-600 hover:underline">Create an account</Link>
            <span className="mt-1 block text-xs">
              Are you a staff member?{' '}
              <Link href="/staff-login" className="text-blue-600 hover:underline">Use staff login →</Link>
            </span>
          </p>
        </form>
      </div>
    </div>
  );
}
