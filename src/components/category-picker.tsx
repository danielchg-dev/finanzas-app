import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { toIconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { colors, fontSize, radius, spacing } from '@/theme';
import type { Category } from '@/types/finance';

type CategoryPickerProps = {
  categories: Category[];
  value: string | null;
  onChange: (id: string) => void;
  error?: string | null;
  /** Muestra una ficha "Nueva" para crear una categoría sin salir del formulario. */
  onCreate?: () => void;
};

/** Categorías como fichas con su ícono y color; se acomodan a nombres largos. */
export function CategoryPicker({ categories, value, onChange, error, onCreate }: CategoryPickerProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>Categoría</Text>
      <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel="Categoría">
        {categories.map((category) => {
          const selected = category.id === value;
          return (
            <Pressable
              key={category.id}
              onPress={() => onChange(category.id)}
              accessibilityRole="radio"
              accessibilityLabel={category.name}
              accessibilityState={{ checked: selected }}
              style={({ pressed }) => [
                styles.item,
                selected && { borderColor: category.color, backgroundColor: colors.surfaceRaised },
                pressed && styles.pressed,
              ]}>
              <IconBadge icon={toIconName(category.icon, 'pricetag')} color={category.color} size={28} />
              <Text style={[styles.name, selected && styles.nameSelected]} numberOfLines={1}>
                {category.name}
              </Text>
            </Pressable>
          );
        })}
        {onCreate && (
          <Pressable
            onPress={onCreate}
            accessibilityRole="button"
            accessibilityLabel="Nueva categoría"
            style={({ pressed }) => [styles.item, styles.create, pressed && styles.pressed]}>
            <Ionicons name="add" size={20} color={colors.primary} />
            <Text style={[styles.name, styles.createText]}>Nueva</Text>
          </Pressable>
        )}
      </View>
      {!!error && <Text style={styles.error}>{error}</Text>}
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
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 40,
    paddingLeft: 6,
    paddingRight: spacing.md - 2,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    maxWidth: '100%',
  },
  pressed: {
    opacity: 0.7,
  },
  name: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    fontWeight: '600',
    flexShrink: 1,
  },
  create: {
    borderStyle: 'dashed',
    paddingLeft: spacing.sm + 2,
  },
  createText: {
    color: colors.primary,
  },
  nameSelected: {
    color: colors.text,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.caption,
  },
});
