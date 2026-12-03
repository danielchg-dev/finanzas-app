import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';

import type { IconName } from '@/components/ui/icon';
import { colors, radius, spacing } from '@/theme';

type FabProps = {
  icon?: IconName;
  label: string;
  onPress: () => void;
};

/** Botón flotante redondo en la esquina inferior derecha. */
export function Fab({ icon = 'add', label, onPress }: FabProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.fab, pressed && styles.pressed]}>
      <Ionicons name={icon} size={30} color={colors.onPrimary} />
    </Pressable>
  );
}

/** Espacio al final de una lista para que el botón flotante no tape el último elemento. */
export const FAB_SPACE = 72;

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    width: 60,
    height: 60,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.4)',
  },
  pressed: {
    backgroundColor: colors.primaryPressed,
  },
});
