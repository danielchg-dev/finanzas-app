import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { addMonths, formatMonthLabel, isSameMonth } from '@/lib/dates';
import { colors, fontSize, radius } from '@/theme';

type MonthNavProps = {
  month: Date;
  onChange: (month: Date) => void;
};

/** Flechas para cambiar de mes. No deja pasar del mes actual. */
export function MonthNav({ month, onChange }: MonthNavProps) {
  const isCurrentMonth = isSameMonth(month, new Date());

  return (
    <View style={styles.container}>
      <Pressable
        onPress={() => onChange(addMonths(month, -1))}
        accessibilityRole="button"
        accessibilityLabel="Mes anterior"
        hitSlop={8}
        style={styles.button}>
        <Ionicons name="chevron-back" size={22} color={colors.text} />
      </Pressable>
      <Text style={styles.label} accessibilityRole="header">
        {formatMonthLabel(month)}
      </Text>
      <Pressable
        onPress={() => onChange(addMonths(month, 1))}
        accessibilityRole="button"
        accessibilityLabel="Mes siguiente"
        hitSlop={8}
        disabled={isCurrentMonth}
        style={[styles.button, isCurrentMonth && styles.disabled]}>
        <Ionicons name="chevron-forward" size={22} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  button: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.3,
  },
  label: {
    color: colors.text,
    fontSize: fontSize.subtitle,
    fontWeight: '700',
  },
});
