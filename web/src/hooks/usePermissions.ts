'use client';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { getPermissions } from '@/lib/permissions';

export function usePermissions() {
  const { role } = useRestaurantContext();
  return getPermissions(role);
}
