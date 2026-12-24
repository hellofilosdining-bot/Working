'use client';
import type { FormEvent } from 'react';
import { toast } from 'sonner';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useRestaurant, useUpdateRestaurant } from '@/hooks/useRestaurant';
import { Button } from '@/components/ui/Button';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Input, Textarea } from '@/components/ui/Input';
import { PageSpinner } from '@/components/ui/Spinner';
import type { Restaurant } from '@/lib/types';

function RestaurantDetailsForm({
  restaurant,
  restaurantId,
}: {
  restaurant: Restaurant;
  restaurantId: string;
}) {
  const updateRestaurant = useUpdateRestaurant(restaurantId);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get('name') ?? '').trim();
    const address = String(formData.get('address') ?? '').trim();
    const phone = String(formData.get('phone') ?? '').trim();
    const gstNumber = String(formData.get('gstNumber') ?? '').trim().toUpperCase();

    if (!name || !address || !phone) {
      toast.error('Restaurant name, address, and phone number are required');
      return;
    }

    try {
      await updateRestaurant.mutateAsync({
        name,
        address,
        phone,
        gstNumber: gstNumber || null,
      });
      toast.success('Restaurant details saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save restaurant details');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Input
        name="name"
        label="Restaurant name *"
        defaultValue={restaurant.name}
        maxLength={100}
        autoComplete="organization"
        required
      />
      <Textarea
        name="address"
        label="Restaurant address *"
        defaultValue={restaurant.address ?? ''}
        maxLength={255}
        rows={3}
        required
      />
      <Input
        name="phone"
        label="Phone number *"
        type="tel"
        defaultValue={restaurant.phone ?? ''}
        maxLength={20}
        autoComplete="tel"
        required
      />
      <Input
        name="gstNumber"
        label="GST number (optional)"
        defaultValue={restaurant.gstNumber ?? ''}
        maxLength={15}
        autoComplete="off"
        placeholder="15-character GSTIN"
      />
      <p className="text-sm text-gray-500">
        The restaurant name, address, and phone number must be completed before bills can be printed.
        The GST number appears on bills only when provided.
      </p>
      <div className="flex justify-end">
        <Button type="submit" loading={updateRestaurant.isPending}>
          Save restaurant details
        </Button>
      </div>
    </form>
  );
}

export default function RestaurantSettingsPage() {
  const { restaurantId, role } = useRestaurantContext();
  const { data: restaurant, isLoading, error } = useRestaurant(restaurantId);

  if (isLoading) return <PageSpinner />;

  if (role !== 'owner') {
    return (
      <div className="p-6">
        <p className="font-semibold text-gray-800">Access restricted</p>
        <p className="mt-1 text-sm text-gray-500">Only the restaurant owner can change these details.</p>
      </div>
    );
  }

  if (error) return <div className="p-6"><ErrorMessage error={error} /></div>;
  if (!restaurant) {
    return <div className="p-6"><ErrorMessage error={new Error('Restaurant details are unavailable')} /></div>;
  }

  return (
    <div className="p-4 md:p-6">
      <section className="mx-auto max-w-2xl rounded-xl border border-gray-200 bg-white p-5 shadow-sm md:p-7">
        <div className="mb-6">
          <h1 className="text-xl font-bold text-gray-900">Restaurant Settings</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage the business details shown on customer bills.
          </p>
        </div>
        <RestaurantDetailsForm key={restaurantId} restaurant={restaurant} restaurantId={restaurantId} />
      </section>
    </div>
  );
}
