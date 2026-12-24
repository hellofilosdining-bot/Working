import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '@/src/context/AuthContext';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [loading,  setLoading]  = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password) return;
    setLoading(true);
    try {
      await signIn(email.trim().toLowerCase(), password);
    } catch (err: any) {
      Alert.alert('Sign in failed', err?.message ?? 'Check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.body}>
        <View style={styles.panel}>
          <View style={styles.logoRow}>
            <View style={styles.logoDot} />
            <View>
              <Text style={styles.logoTitle}>Restaurant OS</Text>
              <Text style={styles.logoSub}>Tablet — Kitchen & Manager</Text>
            </View>
          </View>

          <View style={styles.form}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="you@restaurant.com"
              placeholderTextColor="#6b7280"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
            />

            <Text style={[styles.label, { marginTop: 18 }]}>Password</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor="#6b7280"
              secureTextEntry
              returnKeyType="done"
              onSubmitEditing={handleLogin}
            />

            <TouchableOpacity
              style={[styles.btn, loading && { opacity: 0.6 }]}
              onPress={handleLogin}
              disabled={loading}
              activeOpacity={0.75}
            >
              <Text style={styles.btnText}>{loading ? 'Signing in…' : 'Sign In'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#111827' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  panel: {
    width: 420, backgroundColor: '#1f2937',
    borderRadius: 20, padding: 40,
    borderWidth: 1, borderColor: '#374151',
  },
  logoRow:   { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 36 },
  logoDot:   { width: 44, height: 44, borderRadius: 11, backgroundColor: '#2563eb' },
  logoTitle: { fontSize: 22, fontWeight: '800', color: '#f9fafb' },
  logoSub:   { fontSize: 13, color: '#6b7280', marginTop: 3 },
  form:      {},
  label:     { fontSize: 13, fontWeight: '600', color: '#9ca3af', marginBottom: 8 },
  input: {
    height: 52, borderRadius: 10, borderWidth: 1.5, borderColor: '#374151',
    paddingHorizontal: 14, fontSize: 16, color: '#f9fafb', backgroundColor: '#111827',
  },
  btn: {
    marginTop: 28, height: 56, borderRadius: 12,
    backgroundColor: '#2563eb', alignItems: 'center', justifyContent: 'center',
  },
  btnText: { fontSize: 17, fontWeight: '700', color: '#ffffff' },
});
