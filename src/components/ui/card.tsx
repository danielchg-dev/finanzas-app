import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, spacing } from '@/theme';

type CardProps = {
  children: ReactNode;
  /** Sin relleno interno, para listas que llegan hasta el borde. */
  flush?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Card({ children, flush = false, style }: CardProps) {
  return <View style={[styles.card, !flush && styles.padded, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  padded: {
    padding: spacing.md,
    gap: spacing.xs,
  },
});
