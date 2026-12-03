import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Fab, FAB_SPACE } from '@/components/ui/fab';
import { toIconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useCategories } from '@/hooks/use-categories';
import { colors, fontSize, spacing } from '@/theme';
import type { Category, CategoryKind } from '@/types/finance';

const KIND_SEGMENTS = [
  { value: 'expense', label: 'Gastos', color: colors.danger, softColor: colors.dangerSoft },
  { value: 'income', label: 'Ingresos', color: colors.success, softColor: colors.successSoft },
] as const;

export default function CategoriesScreen() {
  const { categories, isLoading, error, reload } = useCategories();
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [showArchived, setShowArchived] = useState(false);

  const ofKind = categories
    .filter((category) => category.kind === kind)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const active = ofKind.filter((category) => !category.is_archived);
  const archived = ofKind.filter((category) => category.is_archived);

  const open = (category: Category) =>
    router.push({ pathname: '/categories/[id]', params: { id: category.id } });

  return (
    <View style={styles.flex}>
      <Screen edges={HEADER_EDGES} onRefresh={reload}>
        <SegmentedControl
          segments={KIND_SEGMENTS}
          value={kind}
          onChange={(next) => {
            setKind(next);
            setShowArchived(false);
          }}
          accessibilityLabel="Tipo de categoría"
        />

        {!!error && <Notice message={error} />}

        {isLoading ? (
          <ActivityIndicator color={colors.primary} style={styles.loader} />
        ) : active.length === 0 ? (
          <Card>
            <EmptyState
              icon="pricetags-outline"
              title="No tienes categorías activas"
              message="Toca el botón + para crear una."
            />
          </Card>
        ) : (
          <Card flush>
            {active.map((category, index) => (
              <CategoryRow
                key={category.id}
                category={category}
                divider={index > 0}
                onPress={() => open(category)}
              />
            ))}
          </Card>
        )}

        {archived.length > 0 && (
          <>
            <Pressable
              onPress={() => setShowArchived((value) => !value)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showArchived }}
              style={styles.archivedToggle}>
              <Text style={styles.archivedText}>
                {showArchived ? 'Ocultar archivadas' : `Ver archivadas (${archived.length})`}
              </Text>
              <Ionicons name={showArchived ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
            </Pressable>
            {showArchived && (
              <Card flush>
                {archived.map((category, index) => (
                  <CategoryRow
                    key={category.id}
                    category={category}
                    divider={index > 0}
                    onPress={() => open(category)}
                  />
                ))}
              </Card>
            )}
          </>
        )}

        <View style={{ height: FAB_SPACE }} />
      </Screen>

      <Fab
        label="Nueva categoría"
        onPress={() => router.push({ pathname: '/categories/new', params: { kind } })}
      />
    </View>
  );
}

function CategoryRow({
  category,
  divider,
  onPress,
}: {
  category: Category;
  divider: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={category.is_archived ? `${category.name}, archivada` : category.name}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.pressed]}>
      <IconBadge icon={toIconName(category.icon, 'pricetag')} color={category.color} size={36} />
      <Text style={[styles.name, category.is_archived && styles.muted]} numberOfLines={1}>
        {category.name}
      </Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  loader: {
    marginTop: spacing.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    minHeight: 56,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  name: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '600',
  },
  muted: {
    color: colors.textMuted,
  },
  archivedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
  },
  archivedText: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    fontWeight: '600',
  },
});
