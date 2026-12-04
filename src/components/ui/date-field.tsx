import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  addDays,
  addMonths,
  formatDayLabel,
  formatMonthLabel,
  parseISODate,
  startOfMonth,
  todayISO,
  toISODate,
  WEEKDAY_INITIALS,
} from '@/lib/dates';
import { colors, fontSize, radius, spacing } from '@/theme';

type DateFieldProps = {
  label: string;
  /** Fecha "AAAA-MM-DD". */
  value: string;
  onChange: (iso: string) => void;
  /**
   * Atajos: "Hoy / Ayer" para cosas que ya pasaron, "Hoy / Mañana" para fechas futuras,
   * o ninguno (solo el calendario) para fechas lejanas.
   */
  shortcuts?: 'past' | 'future' | 'none';
  hint?: string;
};

/** Selector de fecha: atajos (Hoy / Ayer o Hoy / Mañana) y un calendario para otras fechas. */
export function DateField({ label, value, onChange, shortcuts = 'past', hint }: DateFieldProps) {
  const today = todayISO();
  const second = addDays(today, shortcuts === 'future' ? 1 : -1);
  const isOther = value !== today && value !== second;
  const [calendarOpen, setCalendarOpen] = useState(false);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.quickRow}>
        {shortcuts !== 'none' && (
          <>
            <QuickChip
              label="Hoy"
              selected={value === today}
              onPress={() => {
                onChange(today);
                setCalendarOpen(false);
              }}
            />
            <QuickChip
              label={shortcuts === 'future' ? 'Mañana' : 'Ayer'}
              selected={value === second}
              onPress={() => {
                onChange(second);
                setCalendarOpen(false);
              }}
            />
          </>
        )}
        <QuickChip
          label={shortcuts === 'none' || isOther ? formatDayLabel(value) : 'Otra fecha'}
          icon="calendar-outline"
          selected={shortcuts === 'none' || isOther || calendarOpen}
          onPress={() => setCalendarOpen((open) => !open)}
        />
      </View>
      {calendarOpen && (
        <Calendar
          value={value}
          onChange={(iso) => {
            onChange(iso);
            setCalendarOpen(false);
          }}
        />
      )}
      {!!hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

function QuickChip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: 'calendar-outline';
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}>
      {icon && <Ionicons name={icon} size={16} color={selected ? colors.primary : colors.textMuted} />}
      <Text style={[styles.chipText, selected && styles.chipTextSelected]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function Calendar({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const [month, setMonth] = useState(() => startOfMonth(parseISODate(value)));
  const today = todayISO();

  // Espacios vacíos antes del día 1 (la semana empieza en lunes)
  const leadingBlanks = (month.getDay() + 6) % 7;
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array<null>(leadingBlanks).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) =>
      toISODate(new Date(month.getFullYear(), month.getMonth(), i + 1))
    ),
  ];

  return (
    <View style={styles.calendar}>
      <View style={styles.calendarHeader}>
        <Pressable
          onPress={() => setMonth((m) => addMonths(m, -1))}
          accessibilityRole="button"
          accessibilityLabel="Mes anterior"
          hitSlop={8}
          style={styles.navButton}>
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>
        <Text style={styles.monthLabel}>{formatMonthLabel(month)}</Text>
        <Pressable
          onPress={() => setMonth((m) => addMonths(m, 1))}
          accessibilityRole="button"
          accessibilityLabel="Mes siguiente"
          hitSlop={8}
          style={styles.navButton}>
          <Ionicons name="chevron-forward" size={20} color={colors.text} />
        </Pressable>
      </View>

      <View style={styles.week}>
        {WEEKDAY_INITIALS.map((initial, index) => (
          <Text key={index} style={styles.weekday}>
            {initial}
          </Text>
        ))}
      </View>

      <View style={styles.days}>
        {cells.map((iso, index) => {
          if (!iso) return <View key={`blank-${index}`} style={styles.dayCell} />;
          const selected = iso === value;
          const isToday = iso === today;
          return (
            <Pressable
              key={iso}
              onPress={() => onChange(iso)}
              accessibilityRole="button"
              accessibilityLabel={formatDayLabel(iso)}
              accessibilityState={{ selected }}
              style={styles.dayCell}>
              <View style={[styles.day, isToday && styles.dayToday, selected && styles.daySelected]}>
                <Text style={[styles.dayText, selected && styles.dayTextSelected]}>
                  {parseISODate(iso).getDate()}
                </Text>
              </View>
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
  hint: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
    lineHeight: 18,
  },
  quickRow: {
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
    flexShrink: 1,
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
    flexShrink: 1,
  },
  chipTextSelected: {
    color: colors.text,
  },
  calendar: {
    marginTop: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  navButton: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '600',
  },
  week: {
    flexDirection: 'row',
  },
  weekday: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    color: colors.textSubtle,
    fontSize: 12,
    fontWeight: '600',
    paddingVertical: spacing.xs,
  },
  days: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  day: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayToday: {
    borderWidth: 1,
    borderColor: colors.primary,
  },
  daySelected: {
    backgroundColor: colors.primary,
  },
  dayText: {
    color: colors.text,
    fontSize: fontSize.caption + 1,
  },
  dayTextSelected: {
    color: colors.onPrimary,
    fontWeight: '700',
  },
});
