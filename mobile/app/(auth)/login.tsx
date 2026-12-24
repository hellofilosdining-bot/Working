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
import { Button } from '@/src/components/ui/Button';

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
      // Navigation handled by AuthGate in _layout.tsx
    } catch (err: any) {
      Alert.alert('Sign in failed', err?.message ?? 'Check your credentials and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.body}
      >
        {/* Logo mark */}
        <View style={styles.logoWrap}>
          <View style={styles.logoDot} />
          <Text style={styles.logoTitle}>Restaurant OS</Text>
          <Text style={styles.logoSub}>Staff App</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="you@restaurant.com"
            placeholderTextColor="#9ca3af"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
          />

          <Text style={[styles.label, { marginTop: 16 }]}>Password</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Your password"
            placeholderTextColor="#9ca3af"
            secureTextEntry
            returnKeyType="done"
            onSubmitEditing={handleLogin}
          />

          <Button
            label="Sign In"
            loading={loading}
            style={styles.signInBtn}
            onPress={handleLogin}
          />
        </View>

        <Text style={styles.hint}>
          Contact your restaurant manager to get access.
        </Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ffffff' },
  body: { flex: 1, justifyContent: 'center', paddingHorizontal: 32 },
  logoWrap:  { alignItems: 'center', marginBottom: 48 },
  logoDot: {
    width: 52, height: 52, borderRadius: 14,
    backgroundColor: '#2563eb',
    marginBottom: 14,
  },
  logoTitle: { fontSize: 24, fontWeight: '800', color: '#111827' },
  logoSub:   { fontSize: 14, color: '#6b7280', marginTop: 4 },
  form:      { gap: 4 },
  label:     { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: {
    height: 52, borderRadius: 10, borderWidth: 1.5, borderColor: '#e5e7eb',
    paddingHorizontal: 14, fontSize: 16, color: '#111827', backgroundColor: '#f9fafb',
  },
  signInBtn: { marginTop: 28, height: 52 },
  hint: {
    marginTop: 32, textAlign: 'center', fontSize: 13, color: '#9ca3af',
  },
});
