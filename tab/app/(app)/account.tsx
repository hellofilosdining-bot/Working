import React from 'react';
import { Alert, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '@/src/context/AuthContext';
import { useRestaurantContext } from '@/src/context/RestaurantContext';

export default function AccountScreen() {
  const { session, signOut } = useAuth();
  const { restaurantId, role, restaurants, setActive } = useRestaurantContext();
  const current = restaurants.find((r) => r.id === restaurantId);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>Account</Text>
      </View>

      <View style={styles.body}>
        <View style={styles.card}>
          <Text style={styles.label}>Signed in as</Text>
          <Text style={styles.value}>{session?.user.email}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.label}>Restaurant</Text>
          <Text style={styles.value}>{current?.name ?? '—'}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.label}>Role</Text>
          <Text style={styles.value}>{role ?? '—'}</Text>
        </View>

        {restaurants.length > 1 && (
          <View style={styles.switchSection}>
            <Text style={styles.switchLabel}>Switch Restaurant</Text>
            {restaurants.map((r) => (
              <TouchableOpacity
                key={r.id}
                style={[styles.switchBtn, r.id === restaurantId && styles.switchBtnActive]}
                onPress={() => setActive(r.id, r.role)}
              >
                <Text style={[styles.switchText, r.id === restaurantId && styles.switchTextActive]}>
                  {r.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <TouchableOpacity
          style={styles.signOutBtn}
          onPress={() => Alert.alert('Sign out', 'Are you sure?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign out', style: 'destructive', onPress: signOut },
          ])}
        >
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: '#f9fafb' },
  header: {
    paddingHorizontal: 24, paddingVertical: 18,
    backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e5e7eb',
  },
  title:  { fontSize: 20, fontWeight: '800', color: '#111827' },
  body:   { padding: 24, maxWidth: 480, gap: 14 },
  card: {
    backgroundColor: '#ffffff', borderRadius: 12,
    borderWidth: 1, borderColor: '#e5e7eb', padding: 18,
  },
  label: { fontSize: 11, fontWeight: '600', color: '#9ca3af', marginBottom: 4, letterSpacing: 0.5 },
  value: { fontSize: 16, fontWeight: '600', color: '#111827' },
  switchSection: { gap: 8 },
  switchLabel:   { fontSize: 12, fontWeight: '700', color: '#9ca3af', letterSpacing: 0.5 },
  switchBtn: {
    backgroundColor: '#ffffff', borderRadius: 10,
    borderWidth: 1, borderColor: '#e5e7eb',
    paddingHorizontal: 16, paddingVertical: 13,
  },
  switchBtnActive: { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
  switchText:      { fontSize: 15, color: '#374151', fontWeight: '500' },
  switchTextActive:{ color: '#1d4ed8', fontWeight: '700' },
  signOutBtn: {
    backgroundColor: '#fee2e2', borderRadius: 12,
    paddingVertical: 16, alignItems: 'center',
  },
  signOutText: { fontSize: 15, fontWeight: '700', color: '#dc2626' },
});
