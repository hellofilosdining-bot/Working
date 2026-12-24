import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native';

interface Props {
  categories: string[];
  active: string | null;
  onSelect: (cat: string | null) => void;
  disabled?: boolean;
}

export function CategoryBar({ categories, active, onSelect, disabled }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.scroll, disabled && styles.disabled]}
      contentContainerStyle={styles.content}
    >
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => !disabled && onSelect(null)}
        style={[styles.pill, active === null && styles.pillActive]}
      >
        <Text style={[styles.label, active === null && styles.labelActive]}>All</Text>
      </TouchableOpacity>

      {categories.map((cat) => (
        <TouchableOpacity
          key={cat}
          activeOpacity={0.7}
          onPress={() => !disabled && onSelect(active === cat ? null : cat)}
          style={[styles.pill, active === cat && styles.pillActive]}
        >
          <Text style={[styles.label, active === cat && styles.labelActive]}>{cat}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll:   { flexGrow: 0, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  disabled: { opacity: 0.4 },
  content:  { paddingHorizontal: 12, paddingVertical: 10, gap: 8, flexDirection: 'row' },
  pill: {
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: '#f3f4f6',
  },
  pillActive: { backgroundColor: '#2563eb' },
  label:      { fontSize: 13, fontWeight: '600', color: '#374151' },
  labelActive:{ color: '#ffffff' },
});
