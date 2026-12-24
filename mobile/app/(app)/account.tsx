import React from 'react';
import { Alert, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '@/src/context/AuthContext';
import { useRestaurantContext } from '@/src/context/RestaurantContext';

const ROLE_LABEL: Record<string, string> = {
  owner:   'Owner',
  manager: 'Manager',
  waiter:  'Waiter',
  kitchen: 'Kitchen Staff',
};

const ROLE_COLOR: Record<string, string> = {
  owner:   '#1d4ed8',
  manager: '#15803d',
  waiter:  '#b45309',
  kitchen: '#6d28d9',
};

export default function AccountScreen() {
  const { session, signOut } = useAuth();
  const { restaurantId, role, restaurants, setActive } = useRestaurantContext();

  const currentRestaurant = restaurants.find((r) => r.id === restaurantId);

  const handleSignOut = () => {
    Alert.alert('Sign out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: signOut },
    ]);
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(session?.user.email?.[0] ?? '?').toUpperCase()}
          </Text>
        </View>
        <Text style={styles.email}>{session?.user.email}</Text>
        {role && (
          <View style={[styles.roleBadge, { backgroundColor: ROLE_COLOR[role] + '20' }]}>
            <Text style={[styles.roleText, { color: ROLE_COLOR[role] }]}>
              {ROLE_LABEL[role] ?? role}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Restaurant</Text>
        <Text style={styles.cardValue}>{currentRestaurant?.name ?? '—'}</Text>
      </View>

      {/* Restaurant switcher (if user belongs to multiple) */}
      {restaurants.length > 1 && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>SWITCH RESTAURANT</Text>
          {restaurants.map((r) => (
            <TouchableOpacity
              key={r.id}
              style={[styles.switchBtn, r.id === restaurantId && styles.switchBtnActive]}
              onPress={() => setActive(r.id, r.role)}
            >
              <Text style={[styles.switchBtnText, r.id === restaurantId && styles.switchBtnTextActive]}>
                {r.name}
              </Text>
              {r.id === restaurantId && <Text style={styles.switchCheck}>✓</Text>}
            </TouchableOpacity>
          ))}
        </View>
      )}

      <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut}>
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: '#f9fafb', padding: 20 },
  header: { alignItems: 'center', paddingVertical: 32 },
  avatar: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: '#2563eb',
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 14,
  },
  avatarText:   { fontSize: 28, fontWeight: '800', color: '#ffffff' },
  email:        { fontSize: 16, fontWeight: '600', color: '#111827' },
  roleBadge: {
    marginTop: 8, borderRadius: 99,
    paddingHorizontal: 14, paddingVertical: 5,
  },
  roleText:     { fontSize: 13, fontWeight: '700' },
  card: {
    backgroundColor: '#ffffff', borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb',
    padding: 16, marginBottom: 16,
  },
  cardLabel:    { fontSize: 11, fontWeight: '600', color: '#9ca3af', marginBottom: 4, letterSpacing: 0.5 },
  cardValue:    { fontSize: 15, fontWeight: '600', color: '#111827' },
  section:      { marginBottom: 24 },
  sectionLabel: {
    fontSize: 11, fontWeight: '700', color: '#9ca3af', letterSpacing: 0.8, marginBottom: 8,
  },
  switchBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#ffffff', borderRadius: 10, borderWidth: 1, borderColor: '#e5e7eb',
    paddingHorizontal: 16, paddingVertical: 13, marginBottom: 8,
  },
  switchBtnActive:    { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
  switchBtnText:      { fontSize: 15, color: '#374151', fontWeight: '500' },
  switchBtnTextActive:{ color: '#1d4ed8', fontWeight: '700' },
  switchCheck:        { fontSize: 16, color: '#2563eb', fontWeight: '700' },
  signOutBtn: {
    marginTop: 'auto',
    backgroundColor: '#fee2e2', borderRadius: 12,
    paddingVertical: 16, alignItems: 'center',
  },
  signOutText: { fontSize: 16, fontWeight: '700', color: '#dc2626' },
});
