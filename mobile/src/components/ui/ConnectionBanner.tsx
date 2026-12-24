import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import { useSocketStatus } from '@/src/hooks/useSocketStatus';

export function ConnectionBanner() {
  const status = useSocketStatus();
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (status !== 'connected') {
      Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    } else {
      // Brief "Connected" flash then hide
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.delay(1500),
        Animated.timing(opacity, { toValue: 0, duration: 300, useNativeDriver: true }),
      ]).start();
    }
  }, [status]);

  const bg = status === 'reconnecting' ? '#d97706' : status === 'disconnected' ? '#dc2626' : '#16a34a';
  const label = status === 'reconnecting' ? 'Reconnecting…' : status === 'disconnected' ? 'Offline' : 'Connected';

  return (
    <Animated.View style={[styles.banner, { backgroundColor: bg, opacity }]}>
      <Text style={styles.text}>{label}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    zIndex: 999,
    paddingVertical: 6,
    alignItems: 'center',
  },
  text: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
});
