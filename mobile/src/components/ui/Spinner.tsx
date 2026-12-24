import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

export function Spinner({ color = '#2563eb' }: { color?: string }) {
  return <ActivityIndicator color={color} size="large" />;
}

export function FullScreenSpinner() {
  return (
    <View style={styles.container}>
      <Spinner />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f9fafb',
  },
});
