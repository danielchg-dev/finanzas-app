import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { ColorPicker } from '@/components/ui/color-picker';
import { toIconName, type IconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { IconPicker } from '@/components/ui/icon-picker';
import { Notice } from '@/components/ui/notice';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TextField } from '@/components/ui/text-field';
import { supabase } from '@/lib/supabase';
import { accentColors, colors, fontSize, spacing } from '@/theme';
import { CATEGORY_KIND_LABELS, type Category, type CategoryKind } from '@/types/finance';

const KIND_SEGMENTS = [
  { value: 'expense', label: 'Gasto', color: colors.danger, softColor: colors.dangerSoft },
  { value: 'income', label: 'Ingreso', color: colors.success, softColor: colors.successSoft },
] as const;

type CategoryFormProps = {
  /** Categoría a editar. Si no se pasa, se crea una nueva. */
  category?: Category;
  initialKind?: CategoryKind;
};

/** Vuelve a la pantalla anterior, o a la lista de categorías si se abrió directo. */
export function goBackToCategories() {
  if (router.canGoBack()) router.back();
  else router.replace('/categories');
}

export function CategoryForm({ category, initialKind = 'expense' }: CategoryFormProps) {
  const isEditing = !!category;
  const [kind, setKind] = useState<CategoryKind>(category?.kind ?? initialKind);
  const [name, setName] = useState(category?.name ?? '');
  const [icon, setIcon] = useState<IconName>(toIconName(category?.icon, 'pricetag'));
  const [color, setColor] = useState(category?.color ?? accentColors[0]);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Escribe un nombre para la categoría.');
      return;
    }
    setNameError(null);
    setError(null);
    setSaving(true);

    const values = { name: trimmed, icon, color };
    const { error: saveError } = isEditing
      ? await supabase.from('categories').update(values).eq('id', category.id)
      : await supabase.from('categories').insert({ ...values, kind });
    setSaving(false);

    if (saveError?.code === '23505') {
      // Índice único: no se repite el nombre dentro del mismo tipo
      setNameError(`Ya tienes una categoría de ${CATEGORY_KIND_LABELS[kind].toLowerCase()} con ese nombre.`);
    } else if (saveError) {
      setError('No pudimos guardar la categoría. Revisa tu conexión e intenta de nuevo.');
    } else {
      goBackToCategories();
    }
  }

  return (
    <>
      {/* Vista previa de cómo se verá en los movimientos */}
      <View style={styles.preview}>
        <IconBadge icon={icon} color={color} size={56} />
        <Text style={styles.previewName} numberOfLines={1}>
          {name.trim() || 'Nueva categoría'}
        </Text>
      </View>

      {!isEditing && (
        <SegmentedControl
          segments={KIND_SEGMENTS}
          value={kind}
          onChange={setKind}
          accessibilityLabel="Tipo de categoría"
        />
      )}

      <TextField
        label="Nombre"
        value={name}
        onChangeText={(text) => {
          setName(text);
          if (nameError) setNameError(null);
        }}
        error={nameError}
        placeholder={kind === 'expense' ? 'Ej: Gimnasio' : 'Ej: Arriendo de apartamento'}
        maxLength={40}
        autoCapitalize="sentences"
        hint={isEditing ? `Categoría de ${CATEGORY_KIND_LABELS[kind].toLowerCase()}.` : undefined}
      />

      <ColorPicker label="Color" value={color} onChange={setColor} />

      <IconPicker label="Ícono" value={icon} color={color} onChange={setIcon} />

      {/* Junto al botón, porque la cuadrícula de íconos deja el nombre fuera de la vista */}
      {!!(error || nameError) && <Notice message={error ?? nameError ?? ''} />}

      <Button title={isEditing ? 'Guardar cambios' : 'Crear categoría'} onPress={handleSave} loading={saving} />
    </>
  );
}

const styles = StyleSheet.create({
  preview: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  previewName: {
    color: colors.text,
    fontSize: fontSize.subtitle,
    fontWeight: '700',
  },
});
