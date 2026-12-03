import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fontSize, radius, spacing } from '@/theme';

type NoticeProps = {
  message: string;
  tone?: 'error' | 'success' | 'info' | 'warning';
};

const toneStyles = {
  error: { color: colors.danger, background: colors.dangerSoft, icon: 'alert-circle' },
  success: { color: colors.success, background: colors.successSoft, icon: 'checkmark-circle' },
  info: { color: colors.info, background: colors.infoSoft, icon: 'information-circle' },
  warning: { color: colors.warning, background: colors.warningSoft, icon: 'warning' },
} as const;

/** Mensaje destacado para errores o confirmaciones dentro de un formulario. */
export function Notice({ message, tone = 'error' }: NoticeProps) {
  const t = toneStyles[tone];
  return (
    <View
      style={[styles.container, { backgroundColor: t.background }]}
      accessibilityRole={tone === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion="polite">
      <Ionicons name={t.icon} size={20} color={t.color} />
      <Text style={[styles.text, { color: t.color }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  text: {
    flex: 1,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
  },
});
