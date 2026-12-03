import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { CategoryForm, goBackToCategories } from '@/components/category-form';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { colors, spacing } from '@/theme';
import type { Category, CategoryKind } from '@/types/finance';

export default function EditCategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [category, setCategory] = useState<Category | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'archive' | 'delete' | null>(null);

  useEffect(() => {
    supabase
      .from('categories')
      .select('*')
      .eq('id', id)
      .maybeSingle()
      .then(({ data, error: loadError }) => {
        if (data) setCategory({ ...data, kind: data.kind as CategoryKind });
        else setError(loadError ? 'No pudimos cargar la categoría.' : 'Esta categoría no existe.');
        setIsLoading(false);
      });
  }, [id]);

  async function toggleArchived() {
    if (!category) return;
    const archiving = !category.is_archived;
    if (archiving) {
      const confirmed = await confirmAction({
        title: 'Archivar categoría',
        message: 'Ya no aparecerá al registrar movimientos, pero tus movimientos anteriores la conservan.',
        confirmText: 'Archivar',
      });
      if (!confirmed) return;
    }
    setError(null);
    setBusy('archive');
    const { error: updateError } = await supabase
      .from('categories')
      .update({ is_archived: archiving })
      .eq('id', category.id);
    setBusy(null);
    if (updateError) setError('No pudimos actualizar la categoría. Intenta de nuevo.');
    else goBackToCategories();
  }

  async function handleDelete() {
    if (!category) return;
    const { count } = await supabase
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .eq('category_id', category.id);
    const used = count ?? 0;

    const confirmed = await confirmAction({
      title: 'Eliminar categoría',
      message:
        used > 0
          ? `"${category.name}" tiene ${used === 1 ? '1 movimiento' : `${used} movimientos`}. Quedarán como "Sin categoría" y se borrará su presupuesto. Si solo quieres ocultarla, archívala. Esto no se puede deshacer.`
          : `Se eliminará "${category.name}" y su presupuesto, si tiene. Esto no se puede deshacer.`,
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;

    setError(null);
    setBusy('delete');
    const { error: deleteError } = await supabase.from('categories').delete().eq('id', category.id);
    setBusy(null);
    if (deleteError) setError('No pudimos eliminar la categoría. Intenta de nuevo.');
    else goBackToCategories();
  }

  if (isLoading) {
    return (
      <Screen edges={HEADER_EDGES} centered>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  if (!category) {
    return (
      <Screen edges={HEADER_EDGES}>
        <Notice message={error ?? 'Esta categoría no existe.'} />
        <Button title="Volver a categorías" variant="secondary" onPress={goBackToCategories} />
      </Screen>
    );
  }

  return (
    <Screen edges={HEADER_EDGES}>
      <CategoryForm category={category} />

      <View style={styles.dangerZone}>
        {!!error && <Notice message={error} />}
        <Button
          title={category.is_archived ? 'Restaurar categoría' : 'Archivar categoría'}
          variant="secondary"
          onPress={toggleArchived}
          loading={busy === 'archive'}
          disabled={!!busy}
        />
        <Button
          title="Eliminar categoría"
          variant="danger"
          onPress={handleDelete}
          loading={busy === 'delete'}
          disabled={!!busy}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  dangerZone: {
    gap: spacing.sm,
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
