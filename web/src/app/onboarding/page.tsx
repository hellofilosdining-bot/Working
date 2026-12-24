'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { post, get } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { PageSpinner } from '@/components/ui/Spinner';
import type { RestaurantWithRole } from '@/lib/types';

export default function OnboardingPage() {
  const { session, loading: authLoading } = useAuth();
  const { setActiveRestaurant } = useRestaurantContext();
  const router = useRouter();

  const [name, setName]       = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone]     = useState('');
  const [email, setEmail]     = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingExisting, setCheckingExisting] = useState(true);

  // Redirect to app if user already has a restaurant
  useEffect(() => {
    if (authLoading) return;
    if (!session) { router.push('/login'); return; }

    get<RestaurantWithRole[]>('/api/v1/restaurants').then((restaurants) => {
      if (restaurants.length > 0) {
        const first = restaurants[0];
        setActiveRestaurant(first.id, first.role);
        router.push('/');
      }
    }).catch(() => { /* no restaurants yet */ }).finally(() => {
      setCheckingExisting(false);
    });
  }, [session, authLoading, router, setActiveRestaurant]);

  if (authLoading || checkingExisting) return (
    <div className="flex h-screen items-center justify-center">
      <PageSpinner />
    </div>
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { toast.error('Restaurant name is required'); return; }
    setLoading(true);
    try {
      // Sync user profile first
      await get('/api/v1/users/me');

      const restaurant = await post<RestaurantWithRole>('/api/v1/restaurants', {
        name: name.trim(),
        address: address.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
      });

      setActiveRestaurant(restaurant.id, 'owner');
      toast.success(`${restaurant.name} created! Welcome.`);
      router.push('/');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create restaurant');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-lg">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 shadow-lg">
            <svg className="h-8 w-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Set up your restaurant</h1>
          <p className="mt-1 text-sm text-gray-500">You can update these details anytime in settings</p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-xl bg-white p-8 shadow-sm border border-gray-200 space-y-5">
          <Input
            label="Restaurant Name *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={100}
            placeholder="e.g. The Blue Plate"
            autoFocus
          />
          <Input
            label="Address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="123 Main St, City"
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 555 000 0000"
            />
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="info@restaurant.com"
            />
          </div>

          <div className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-700">
            You will be assigned as the <strong>Owner</strong> of this restaurant. You can add staff after setup.
          </div>

          <Button type="submit" loading={loading} className="w-full justify-center" size="lg">
            Create Restaurant →
          </Button>
        </form>
      </div>
    </div>
  );
}
