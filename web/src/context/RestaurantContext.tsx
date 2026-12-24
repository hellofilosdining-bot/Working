'use client';
import { createContext, useContext, useState } from 'react';
import type { UserRole } from '@/lib/types';

interface RestaurantContextValue {
  restaurantId: string;
  role: UserRole | null;
  setActiveRestaurant: (id: string, role: UserRole) => void;
}

const RestaurantContext = createContext<RestaurantContextValue>({
  restaurantId: '',
  role: null,
  setActiveRestaurant: () => {},
});

const STORAGE_KEY = 'ros_restaurant_id';

// Read the last-used restaurant ID synchronously so it is available on the
// very first render (before any useEffect fires). This lets AppLayout skip the
// "waiting for restaurantId" spinner on returning users.
function readStoredRestaurantId(): string {
  if (typeof window === 'undefined') return '';
  try { return localStorage.getItem(STORAGE_KEY) ?? ''; } catch { return ''; }
}

export function RestaurantProvider({ children }: { children: React.ReactNode }) {
  const [restaurantId, setRestaurantId] = useState<string>(readStoredRestaurantId);
  // Role is never read from localStorage — it must come from the authenticated
  // API response (set via setActiveRestaurant in AppLayout) so that a
  // manipulated localStorage value cannot influence UI permission checks.
  const [role, setRole] = useState<UserRole | null>(null);

  const setActiveRestaurant = (id: string, r: UserRole) => {
    setRestaurantId(id);
    setRole(r);
    localStorage.setItem(STORAGE_KEY, id);
  };

  return (
    <RestaurantContext.Provider value={{ restaurantId, role, setActiveRestaurant }}>
      {children}
    </RestaurantContext.Provider>
  );
}

export function useRestaurantContext() {
  return useContext(RestaurantContext);
}
