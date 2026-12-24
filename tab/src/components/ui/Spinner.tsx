import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

export function Spinner({ color = '#2563eb' }: { color?: string }) {
  return <ActivityIndicator color={color} size="large" />;
}

export function FullScreenSpinner({ color = '#2563eb' }: { color?: string }) {
  return (
    <View style={styles.root}>
      <ActivityIndicator color={color} size="large" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f9fafb' },
});
