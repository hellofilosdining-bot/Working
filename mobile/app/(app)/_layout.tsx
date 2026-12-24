import React from 'react';
import { Tabs } from 'expo-router';
import { Text, View } from 'react-native';
import { useRestaurantContext } from '@/src/context/RestaurantContext';
import { useRealtimeSync } from '@/src/hooks/useRealtimeSync';
import { ConnectionBanner } from '@/src/components/ui/ConnectionBanner';
import { FullScreenSpinner } from '@/src/components/ui/Spinner';

function TabIcon({ name, focused }: { name: string; focused: boolean }) {
  const icons: Record<string, string> = {
    Tables: '⊞', Order: '🛒', Queue: '📋', Dashboard: '📊', Account: '👤',
  };
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.5 }}>{icons[name] ?? '•'}</Text>
    </View>
  );
}

export default function AppLayout() {
  const { role, isReady } = useRestaurantContext();
  useRealtimeSync();

  if (!isReady) return <FullScreenSpinner />;

  const isKitchen = role === 'kitchen';
  const isWaiter  = role === 'waiter';
  const isManager = role === 'manager' || role === 'owner';

  return (
    <View style={{ flex: 1 }}>
      <ConnectionBanner />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: '#2563eb',
          tabBarInactiveTintColor: '#9ca3af',
          tabBarStyle: {
            borderTopWidth: 1,
            borderTopColor: '#f3f4f6',
            backgroundColor: '#ffffff',
            paddingBottom: 6,
            height: 62,
          },
        }}
      >
        {/* Tables tab — waiter + manager/owner only */}
        <Tabs.Screen
          name="index"
          options={{
            title: isKitchen ? 'Queue' : 'Tables',
            tabBarIcon: ({ focused }) => (
              <TabIcon name={isKitchen ? 'Queue' : 'Tables'} focused={focused} />
            ),
            href: isKitchen ? null : undefined,
          }}
        />

        {/* POS tab — waiter only */}
        <Tabs.Screen
          name="pos"
          options={{
            title: 'Order',
            tabBarIcon: ({ focused }) => <TabIcon name="Order" focused={focused} />,
            href: isWaiter ? undefined : null,
          }}
        />

        {/* KDS tab — kitchen always visible; manager also can see it */}
        <Tabs.Screen
          name="kds"
          options={{
            title: 'Queue',
            tabBarIcon: ({ focused }) => <TabIcon name="Queue" focused={focused} />,
            href: isKitchen || isManager ? undefined : null,
          }}
        />

        {/* Account tab — always visible */}
        <Tabs.Screen
          name="account"
          options={{
            title: 'Account',
            tabBarIcon: ({ focused }) => <TabIcon name="Account" focused={focused} />,
          }}
        />
      </Tabs>
    </View>
  );
}
