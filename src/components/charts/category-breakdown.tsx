import { StyleSheet, Text, View } from 'react-native';

import { toIconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { formatMoney, formatPercent } from '@/lib/format';
import { colors, fontSize, radius, spacing } from '@/theme';
import type { MonthlySummaryRow } from '@/types/finance';

/** Cuántas categorías se muestran por separado; el resto se agrupa en "Otras". */
const MAX_SLICES = 5;

type Slice = { key: string; name: string; icon: string; color: string; total: number };

/** En qué se fue la plata: barra apilada por categoría y la lista con montos y porcentajes. */
export function CategoryBreakdown({ rows }: { rows: MonthlySummaryRow[] }) {
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  if (total <= 0) return null;

  const sorted = [...rows].sort((a, b) => b.total - a.total);
  const slices: Slice[] = sorted.slice(0, sorted.length > MAX_SLICES + 1 ? MAX_SLICES : undefined).map((row) => ({
    key: row.category_id ?? 'none',
    name: row.category_name,
    icon: row.icon,
    color: row.color,
    total: row.total,
  }));
  const rest = sorted.slice(slices.length);
  if (rest.length) {
    slices.push({
      key: 'others',
      name: rest.length === 1 ? rest[0].category_name : `Otras ${rest.length} categorías`,
      icon: 'ellipsis-horizontal',
      color: colors.textSubtle,
      total: rest.reduce((sum, row) => sum + row.total, 0),
    });
  }

  return (
    <View style={styles.container}>
      <View
        style={styles.bar}
        accessible
        accessibilityLabel={`Gastos por categoría: ${slices
          .map((slice) => `${slice.name} ${formatPercent((slice.total / total) * 100)}`)
          .join(', ')}`}>
        {slices.map((slice) => (
          <View key={slice.key} style={[styles.segment, { flex: slice.total, backgroundColor: slice.color }]} />
        ))}
      </View>

      {slices.map((slice) => (
        <View key={slice.key} style={styles.row}>
          <IconBadge icon={toIconName(slice.icon, 'pricetag')} color={slice.color} size={32} />
          <Text style={styles.name} numberOfLines={2}>
            {slice.name}
          </Text>
          <Text style={styles.percent}>{formatPercent((slice.total / total) * 100)}</Text>
          <Text style={styles.amount}>{formatMoney(slice.total)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm + 2,
  },
  bar: {
    flexDirection: 'row',
    height: 14,
    gap: 2,
    borderRadius: radius.full,
    overflow: 'hidden',
    marginBottom: spacing.xs,
  },
  segment: {
    minWidth: 3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  name: {
    flex: 1,
    minWidth: 0,
    color: colors.text,
    fontSize: fontSize.caption + 1,
    fontWeight: '600',
  },
  percent: {
    minWidth: 34,
    textAlign: 'right',
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontVariant: ['tabular-nums'],
  },
  amount: {
    color: colors.text,
    fontSize: fontSize.caption + 1,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
