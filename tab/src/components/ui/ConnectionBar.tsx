import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSocketStatus } from '@/src/hooks/useSocketStatus';

export function ConnectionBar() {
  const status = useSocketStatus();
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (status !== 'connected') {
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    } else {
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }),
        Animated.delay(1200),
        Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }),
      ]).start();
    }
  }, [status]);

  const bg = status === 'reconnecting' ? '#d97706' : status === 'disconnected' ? '#dc2626' : '#16a34a';
  const label = status === 'reconnecting' ? '⟳  Reconnecting…' : status === 'disconnected' ? '✕  Offline' : '✓  Connected';

  return (
    <Animated.View style={[styles.bar, { backgroundColor: bg, opacity }]}>
      <Text style={styles.text}>{label}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute', top: 0, left: 0, right: 0, zIndex: 999,
    paddingVertical: 7, alignItems: 'center',
  },
  text: { color: '#fff', fontSize: 13, fontWeight: '700', letterSpacing: 0.3 },
});
