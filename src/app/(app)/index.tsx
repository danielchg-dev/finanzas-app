import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { supabase } from '@/lib/supabase';
import { useBiometricLock } from '@/providers/biometric-lock';
import { useSession } from '@/providers/session-provider';
import { colors, fontSize, radius, spacing } from '@/theme';

// Inicio provisional: el resumen del mes llega en el paso 9.
export default function HomeScreen() {
  const { session } = useSession();
  const { isAvailable, isEnabled, setEnabled } = useBiometricLock();
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('profiles')
      .select('full_name')
      .maybeSingle()
      .then(({ data }) => setName(data?.full_name ?? null));
  }, []);

  const firstName = name?.split(' ')[0];

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.greeting} accessibilityRole="header">
          Hola{firstName ? `, ${firstName}` : ''} 👋
        </Text>
        <Text style={styles.email}>{session?.user.email}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Tu sesión está activa</Text>
        <Text style={styles.cardText}>
          Pronto aquí verás tus cuentas, movimientos y presupuestos.
        </Text>
      </View>

      {isAvailable && (
        <View style={[styles.card, styles.row]}>
          <View style={styles.rowText}>
            <Text style={styles.cardTitle}>Desbloqueo con huella</Text>
            <Text style={styles.cardText}>Pide tu huella al abrir la app.</Text>
          </View>
          <Switch
            value={isEnabled}
            onValueChange={setEnabled}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors.text}
            accessibilityLabel="Desbloqueo con huella"
          />
        </View>
      )}

      <Button title="Cerrar sesión" variant="danger" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.xs,
    marginVertical: spacing.lg,
  },
  greeting: {
    color: colors.text,
    fontSize: fontSize.title,
    fontWeight: '700',
  },
  email: {
    color: colors.textMuted,
    fontSize: fontSize.body,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  rowText: {
    flex: 1,
    gap: spacing.xs,
  },
  cardTitle: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '600',
  },
  cardText: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
  },
});
