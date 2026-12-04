import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatMonthLabel, formatShortMonth, parseISODate } from '@/lib/dates';
import { formatCompactMoney, formatMoney } from '@/lib/format';
import { colors, fontSize, radius, spacing } from '@/theme';
import type { MonthlyTotals } from '@/types/finance';

const CHART_HEIGHT = 120;

/** Ingresos contra gastos de los últimos meses. Tocar un mes muestra sus cifras. */
export function MonthlyTrend({ months }: { months: MonthlyTotals[] }) {
  const [selected, setSelected] = useState(months.length - 1);
  const max = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
  const active = months[Math.min(selected, months.length - 1)];
  if (!active) return null;

  const balance = active.income - active.expense;
  const barHeight = (value: number) => (value > 0 ? Math.max(3, (value / max) * CHART_HEIGHT) : 0);

  return (
    <View style={styles.container}>
      <View style={styles.legend}>
        <LegendDot color={colors.success} label="Ingresos" />
        <LegendDot color={colors.danger} label="Gastos" />
        <Text style={styles.scale}>Máx. {formatCompactMoney(max)}</Text>
      </View>

      <View style={styles.chart}>
        {months.map((m, index) => {
          const isActive = index === selected;
          const date = parseISODate(m.month);
          return (
            <Pressable
              key={m.month}
              onPress={() => setSelected(index)}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`${formatMonthLabel(date)}: ingresos ${formatMoney(m.income)}, gastos ${formatMoney(m.expense)}`}
              style={[styles.column, isActive && styles.columnActive]}>
              <View style={styles.bars}>
                <View style={[styles.bar, { height: barHeight(m.income), backgroundColor: colors.success }]} />
                <View style={[styles.bar, { height: barHeight(m.expense), backgroundColor: colors.danger }]} />
              </View>
              <Text style={[styles.month, isActive && styles.monthActive]}>{formatShortMonth(date)}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.detail}>
        <Text style={styles.detailTitle}>{formatMonthLabel(parseISODate(active.month))}</Text>
        <View style={styles.detailRow}>
          <Figure label="Ingresos" value={formatMoney(active.income)} color={colors.success} />
          <Figure label="Gastos" value={formatMoney(active.expense)} color={colors.danger} />
          <Figure
            label="Balance"
            value={formatMoney(balance)}
            color={balance < 0 ? colors.danger : colors.text}
          />
        </View>
      </View>
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

function Figure({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.figure}>
      <Text style={styles.figureLabel}>{label}</Text>
      <Text style={[styles.figureValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: radius.full,
  },
  legendText: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
  },
  scale: {
    flex: 1,
    textAlign: 'right',
    color: colors.textSubtle,
    fontSize: 12,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  column: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    borderRadius: radius.sm,
  },
  columnActive: {
    backgroundColor: colors.surfaceRaised,
  },
  bars: {
    height: CHART_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
  },
  bar: {
    width: 10,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  month: {
    color: colors.textSubtle,
    fontSize: 12,
    fontWeight: '600',
  },
  monthActive: {
    color: colors.text,
  },
  detail: {
    gap: spacing.xs,
  },
  detailTitle: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  detailRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  figure: {
    flex: 1,
    gap: 2,
  },
  figureLabel: {
    color: colors.textSubtle,
    fontSize: 12,
  },
  figureValue: {
    fontSize: fontSize.caption + 2,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
