import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { supabase } from '@/lib/supabase';
import type { Category, CategoryKind } from '@/types/finance';

/** Categorías del usuario (incluye archivadas, para mostrar movimientos viejos). */
export function useCategories() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const { data, error: loadError } = await supabase.from('categories').select('*').order('created_at');
    if (loadError) {
      setError('No pudimos cargar las categorías. Revisa tu conexión.');
    } else {
      setCategories(data.map((category) => ({ ...category, kind: category.kind as CategoryKind })));
      setError(null);
    }
    setIsLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  return { categories, isLoading, error, reload };
}
