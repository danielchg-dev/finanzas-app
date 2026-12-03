import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, maxContentWidth, spacing } from '@/theme';

type ScreenProps = {
  children: ReactNode;
  /** Centra el contenido verticalmente (útil para formularios cortos). */
  centered?: boolean;
  /** Bordes que respetan la zona segura. En pestañas o con encabezado se omite alguno. */
  edges?: Edge[];
  /** Permite recargar deslizando hacia abajo. */
  onRefresh?: () => Promise<unknown>;
};

export function Screen({ children, centered = false, edges, onRefresh }: ScreenProps) {
  const [refreshing, setRefreshing] = useState(false);

  async function handleRefresh() {
    if (!onRefresh) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={edges}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.scroll, centered && styles.centered]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={colors.primary}
                colors={[colors.primary]}
                progressBackgroundColor={colors.surfaceRaised}
              />
            ) : undefined
          }>
          <View style={styles.content}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Pantallas dentro de las pestañas: la barra inferior ya cubre el borde de abajo. */
export const TAB_EDGES: Edge[] = ['top', 'left', 'right'];
/** Pantallas con encabezado: el encabezado ya cubre el borde de arriba. */
export const HEADER_EDGES: Edge[] = ['bottom', 'left', 'right'];

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    padding: spacing.lg,
    alignItems: 'center',
  },
  centered: {
    justifyContent: 'center',
  },
  content: {
    width: '100%',
    maxWidth: maxContentWidth,
    gap: spacing.md,
  },
});
