import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '@/src/lib/api';
import { saveActiveRestaurant, loadActiveRestaurant } from '@/src/lib/storage';
import { useAuth } from './AuthContext';
import type { UserRole, Restaurant } from '@/src/lib/types';

interface RestaurantContextValue {
  restaurantId: string;
  role:         UserRole | null;
  restaurants:  Restaurant[];
  isReady:      boolean;
  setActive:    (id: string, role: UserRole) => void;
}

const RestaurantContext = createContext<RestaurantContextValue | null>(null);

export function RestaurantProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  const [restaurantId, setRestaurantId] = useState('');
  const [role,         setRole]         = useState<UserRole | null>(null);
  const [restaurants,  setRestaurants]  = useState<Restaurant[]>([]);
  const [isReady,      setIsReady]      = useState(false);

  useEffect(() => {
    if (!session) {
      setIsReady(false);
      return;
    }

    let cancelled = false;

    async function init() {
      try {
        const data = await api.get<Restaurant[]>('/api/restaurants/mine');
        if (cancelled) return;

        setRestaurants(data);
        if (data.length === 0) { setIsReady(true); return; }

        // Prefer the last active restaurant saved in storage
        const saved = await loadActiveRestaurant();
        const match = saved ? data.find((r) => r.id === saved.id) : null;
        const target = match ?? data[0];

        setRestaurantId(target.id);
        setRole(target.role);
        await saveActiveRestaurant({ id: target.id, role: target.role });
        setIsReady(true);
      } catch {
        setIsReady(true);
      }
    }

    init();
    return () => { cancelled = true; };
  }, [session?.user.id]);

  const setActive = (id: string, r: UserRole) => {
    setRestaurantId(id);
    setRole(r);
    saveActiveRestaurant({ id, role: r });
  };

  return (
    <RestaurantContext.Provider value={{ restaurantId, role, restaurants, isReady, setActive }}>
      {children}
    </RestaurantContext.Provider>
  );
}

export function useRestaurantContext() {
  const ctx = useContext(RestaurantContext);
  if (!ctx) throw new Error('useRestaurantContext must be inside RestaurantProvider');
  return ctx;
}
