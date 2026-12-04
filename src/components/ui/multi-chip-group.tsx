import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fontSize, radius, spacing } from '@/theme';

type MultiChipGroupProps = {
  label: string;
  options: readonly { value: string; label: string }[];
  values: string[];
  onChange: (values: string[]) => void;
  error?: string | null;
  hint?: string;
};

/** Varias opciones a la vez, mostradas como fichas con una marca. */
export function MultiChipGroup({ label, options, values, onChange, error, hint }: MultiChipGroupProps) {
  const toggle = (value: string) =>
    onChange(values.includes(value) ? values.filter((v) => v !== value) : [...values, value]);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.chips}>
        {options.map((option) => {
          const selected = values.includes(option.value);
          return (
            <Pressable
              key={option.value}
              onPress={() => toggle(option.value)}
              accessibilityRole="checkbox"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: selected }}
              style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}>
              <Ionicons
                name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                size={16}
                color={selected ? colors.primary : colors.textSubtle}
              />
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : !!hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.successSoft,
  },
  pressed: {
    opacity: 0.7,
  },
  chipText: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    fontWeight: '600',
  },
  chipTextSelected: {
    color: colors.text,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.caption,
  },
  hint: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
    lineHeight: 18,
  },
});
