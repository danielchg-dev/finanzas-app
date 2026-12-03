import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { accentColors, colors, fontSize, radius, spacing } from '@/theme';

type ColorPickerProps = {
  label: string;
  value: string;
  onChange: (color: string) => void;
};

const COLOR_NAMES: Record<string, string> = {
  '#22C55E': 'Verde',
  '#38BDF8': 'Azul',
  '#A78BFA': 'Morado',
  '#F472B6': 'Rosado',
  '#FB923C': 'Naranja',
  '#FACC15': 'Amarillo',
  '#2DD4BF': 'Turquesa',
  '#F87171': 'Rojo',
};

export function ColorPicker({ label, value, onChange }: ColorPickerProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {accentColors.map((color) => {
          const selected = color.toLowerCase() === value.toLowerCase();
          return (
            <Pressable
              key={color}
              onPress={() => onChange(color)}
              accessibilityRole="radio"
              accessibilityLabel={COLOR_NAMES[color]}
              accessibilityState={{ checked: selected }}
              hitSlop={4}
              style={[styles.swatch, { backgroundColor: color }, selected && styles.selected]}>
              {selected && <Ionicons name="checkmark" size={20} color={colors.onPrimary} />}
            </Pressable>
          );
        })}
      </View>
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
  swatches: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  swatch: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: {
    borderWidth: 3,
    borderColor: colors.text,
  },
});
