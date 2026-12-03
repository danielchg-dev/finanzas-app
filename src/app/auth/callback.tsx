import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';

import { AuthHeader } from '@/components/auth-header';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { getAuthErrorMessage, parseAuthLink } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors, fontSize, spacing } from '@/theme';

/**
 * Aquí llegan los enlaces de los correos de Supabase:
 * - confirmar la cuenta → abre el inicio
 * - recuperar la contraseña → abre la pantalla para crear una nueva
 */
export default function AuthCallbackScreen() {
  const nativeUrl = Linking.useURL();
  const handled = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const url = Platform.OS === 'web' ? window.location.href : nativeUrl;
    if (!url || handled.current) return;
    handled.current = true;

    async function completeSignIn(link: string) {
      const params = parseAuthLink(link);

      if (params.errorCode || params.errorDescription) {
        setError(
          params.errorCode === 'otp_expired'
            ? 'El enlace expiró o ya fue usado. Solicita uno nuevo.'
            : 'No pudimos validar el enlace. Solicita uno nuevo.'
        );
        return;
      }

      if (params.accessToken && params.refreshToken) {
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: params.accessToken,
          refresh_token: params.refreshToken,
        });
        if (sessionError) {
          setError(getAuthErrorMessage(sessionError));
          return;
        }
      }

      router.replace(params.type === 'recovery' ? '/update-password' : '/');
    }

    completeSignIn(url);
  }, [nativeUrl]);

  if (error) {
    return (
      <Screen centered>
        <AuthHeader title="Enlace no válido" />
        <Notice message={error} />
        <Button title="Ir a iniciar sesión" onPress={() => router.replace('/sign-in')} />
      </Screen>
    );
  }

  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.loadingText}>Verificando enlace…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    backgroundColor: colors.background,
  },
  loadingText: {
    color: colors.textMuted,
    fontSize: fontSize.body,
  },
});
