import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableOpacityProps,
} from 'react-native';

interface ButtonProps extends TouchableOpacityProps {
  label: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

const BG: Record<string, string> = {
  primary:   '#2563eb',
  secondary: '#f3f4f6',
  danger:    '#dc2626',
  ghost:     'transparent',
};
const FG: Record<string, string> = {
  primary:   '#ffffff',
  secondary: '#374151',
  danger:    '#ffffff',
  ghost:     '#2563eb',
};
const H: Record<string, number> = { sm: 38, md: 48, lg: 56 };
const FS: Record<string, number> = { sm: 13, md: 15, lg: 17 };

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  style,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      disabled={disabled || loading}
      style={[
        styles.base,
        { backgroundColor: BG[variant], height: H[size], opacity: (disabled || loading) ? 0.5 : 1 },
        style,
      ]}
      {...rest}
    >
      {loading
        ? <ActivityIndicator color={FG[variant]} size="small" />
        : <Text style={[styles.label, { color: FG[variant], fontSize: FS[size] }]}>{label}</Text>
      }
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  label: {
    fontWeight: '600',
    letterSpacing: 0.1,
  },
});
