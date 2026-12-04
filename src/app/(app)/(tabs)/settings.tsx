import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { IconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { PageHeader } from '@/components/ui/page-header';
import { Screen, TAB_EDGES } from '@/components/ui/screen';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { useBiometricLock } from '@/providers/biometric-lock';
import { useSession } from '@/providers/session-provider';
import { colors, fontSize, spacing } from '@/theme';

export default function SettingsScreen() {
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

  async function handleSignOut() {
    const confirmed = await confirmAction({
      title: 'Cerrar sesión',
      message: '¿Seguro que quieres salir de tu cuenta?',
      confirmText: 'Cerrar sesión',
      destructive: true,
    });
    if (confirmed) await supabase.auth.signOut();
  }

  return (
    <Screen edges={TAB_EDGES}>
      <PageHeader title="Ajustes" />

      <Card>
        <Text style={styles.title}>{name || 'Tu perfil'}</Text>
        <Text style={styles.text}>{session?.user.email}</Text>
      </Card>

      <Card flush>
        <SettingsLink
          icon="chatbubbles"
          color={AI_COLOR}
          title="Asistente con IA"
          text="Pregúntale lo que quieras sobre tus gastos, presupuestos y metas."
          onPress={() => router.push('/ai/assistant')}
        />
        <SettingsLink
          divider
          icon="sparkles"
          color={AI_COLOR}
          title="Resumen y consejos"
          text="Cómo te fue esta semana o este mes, con alertas y consejos."
          onPress={() => router.push('/ai/summary')}
        />
      </Card>

      <Card flush>
        <SettingsLink
          icon="flag"
          color={colors.warning}
          title="Metas de ahorro"
          text="Aparta plata para un viaje, una moto o un fondo de emergencia."
          onPress={() => router.push('/goals')}
        />
        <SettingsLink
          divider
          icon="card"
          color={colors.danger}
          title="Deudas y préstamos"
          text="Lo que debes y lo que te deben, con cuotas e intereses."
          onPress={() => router.push('/debts')}
        />
        <SettingsLink
          divider
          icon="airplane"
          color="#0891B2"
          title="Viajes"
          text="Presupuesto del viaje, gastos en otra moneda y cuentas con amigos."
          onPress={() => router.push('/trips')}
        />
        <SettingsLink
          divider
          icon="repeat"
          color={colors.info}
          title="Pagos recurrentes"
          text="Arriendo, servicios, suscripciones, salario."
          onPress={() => router.push('/recurring')}
        />
        <SettingsLink
          icon="cloud-upload"
          color={colors.success}
          title="Importar movimientos"
          text="Trae los movimientos del extracto de tu banco (CSV)."
          onPress={() => router.push('/import')}
          divider
        />
        <SettingsLink
          icon="pricetags"
          color={colors.primary}
          title="Categorías"
          text="Crea, edita o archiva tus categorías."
          onPress={() => router.push('/categories')}
          divider
        />
      </Card>

      {isAvailable && (
        <Card style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.title}>Desbloqueo con huella</Text>
            <Text style={styles.text}>Pide tu huella al abrir la app.</Text>
          </View>
          <Switch
            value={isEnabled}
            onValueChange={setEnabled}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors.text}
            accessibilityLabel="Desbloqueo con huella"
          />
        </Card>
      )}

      <Button title="Cerrar sesión" variant="danger" onPress={handleSignOut} />
    </Screen>
  );
}

/** Color de las funciones de inteligencia artificial. */
const AI_COLOR = '#A78BFA';

function SettingsLink({
  icon,
  color,
  title,
  text,
  onPress,
  divider,
}: {
  icon: IconName;
  color: string;
  title: string;
  text: string;
  onPress: () => void;
  divider?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.link, divider && styles.divider, pressed && styles.pressed]}>
      <IconBadge icon={icon} color={color} size={36} />
      <View style={styles.rowText}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.text}>{text}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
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
  title: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '600',
  },
  text: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
  },
});
