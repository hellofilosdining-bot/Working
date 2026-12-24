import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Slot, useRouter, usePathname } from 'expo-router';
import { useRestaurantContext } from '@/src/context/RestaurantContext';
import { useAuth } from '@/src/context/AuthContext';
import { useRealtimeSync } from '@/src/hooks/useRealtimeSync';
import { ConnectionBar } from '@/src/components/ui/ConnectionBar';
import { Spinner } from '@/src/components/ui/Spinner';

// Tablet uses a persistent left sidebar navigation — optimized for landscape.

const NAV_ITEMS = [
  { href: '/(app)',           label: 'KDS',        role: ['kitchen', 'manager', 'owner'] },
  { href: '/(app)/dashboard', label: 'Dashboard',  role: ['manager', 'owner'] },
  { href: '/(app)/bill',      label: 'Billing',    role: ['manager', 'owner'] },
  { href: '/(app)/account',   label: 'Account',    role: ['kitchen', 'manager', 'owner', 'waiter'] },
];

function Sidebar() {
  const { role, restaurantId, restaurants } = useRestaurantContext();
  const { session, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const currentRestaurant = restaurants.find((r) => r.id === restaurantId);
  const visibleItems = NAV_ITEMS.filter((n) => !role || n.role.includes(role));

  return (
    <View style={styles.sidebar}>
      {/* Logo */}
      <View style={styles.sidebarLogo}>
        <View style={styles.logoDot} />
        <View style={{ flex: 1 }}>
          <Text style={styles.logoName} numberOfLines={1}>{currentRestaurant?.name ?? 'Restaurant OS'}</Text>
          <Text style={styles.logoRole}>{role ?? ''}</Text>
        </View>
      </View>

      {/* Nav items */}
      <View style={styles.nav}>
        {visibleItems.map((item) => {
          const active = pathname === item.href || (item.href !== '/(app)' && pathname.startsWith(item.href));
          return (
            <TouchableOpacity
              key={item.href}
              activeOpacity={0.75}
              onPress={() => router.replace(item.href as any)}
              style={[styles.navItem, active && styles.navItemActive]}
            >
              <Text style={[styles.navLabel, active && styles.navLabelActive]}>{item.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* User footer */}
      <View style={styles.sidebarFooter}>
        <Text style={styles.footerEmail} numberOfLines={1}>{session?.user.email}</Text>
        <TouchableOpacity onPress={signOut}>
          <Text style={styles.signOutText}>Sign out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function AppLayout() {
  const { isReady } = useRestaurantContext();
  useRealtimeSync();

  if (!isReady) return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#111827' }}>
      <Spinner color="#2563eb" />
    </View>
  );

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <ConnectionBar />
      <View style={styles.body}>
        <Sidebar />
        <View style={styles.content}>
          <Slot />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: '#111827' },
  body:    { flex: 1, flexDirection: 'row' },
  sidebar: {
    width: 200,
    backgroundColor: '#1f2937',
    borderRightWidth: 1,
    borderRightColor: '#374151',
    paddingVertical: 16,
  },
  sidebarLogo: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingBottom: 20,
    borderBottomWidth: 1, borderBottomColor: '#374151',
  },
  logoDot:      { width: 32, height: 32, borderRadius: 8, backgroundColor: '#2563eb' },
  logoName:     { fontSize: 13, fontWeight: '700', color: '#f9fafb' },
  logoRole:     { fontSize: 11, color: '#6b7280', textTransform: 'capitalize' },
  nav:          { flex: 1, paddingHorizontal: 10, paddingTop: 16, gap: 4 },
  navItem: {
    paddingHorizontal: 12, paddingVertical: 12, borderRadius: 10,
  },
  navItemActive: { backgroundColor: '#2563eb' },
  navLabel:      { fontSize: 14, fontWeight: '600', color: '#9ca3af' },
  navLabelActive:{ color: '#ffffff' },
  sidebarFooter: {
    paddingHorizontal: 16, paddingTop: 16,
    borderTopWidth: 1, borderTopColor: '#374151',
    gap: 6,
  },
  footerEmail:  { fontSize: 11, color: '#6b7280' },
  signOutText:  { fontSize: 13, color: '#ef4444', fontWeight: '600' },
  content:      { flex: 1, backgroundColor: '#f9fafb' },
});
