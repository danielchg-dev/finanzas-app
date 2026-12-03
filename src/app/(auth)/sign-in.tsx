import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AuthHeader } from '@/components/auth-header';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { getAuthErrorMessage, isValidEmail } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors, fontSize, spacing } from '@/theme';

export default function SignInScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSignIn() {
    const errors: typeof fieldErrors = {};
    if (!isValidEmail(email)) errors.email = 'Escribe un correo válido.';
    if (!password) errors.password = 'Escribe tu contraseña.';
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length) return;

    setLoading(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    setLoading(false);

    // Si todo sale bien, la sesión cambia y la app abre el inicio sola
    if (signInError) setError(getAuthErrorMessage(signInError));
  }

  return (
    <Screen centered>
      <AuthHeader title="Bienvenido de nuevo" subtitle="Inicia sesión para ver tus finanzas." />

      {!!error && <Notice message={error} />}

      <TextField
        label="Correo"
        value={email}
        onChangeText={setEmail}
        error={fieldErrors.email}
        placeholder="tucorreo@ejemplo.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
      />
      <TextField
        label="Contraseña"
        value={password}
        onChangeText={setPassword}
        error={fieldErrors.password}
        placeholder="Tu contraseña"
        isPassword
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={handleSignIn}
      />

      <Link href="/forgot-password" style={styles.forgot}>
        ¿Olvidaste tu contraseña?
      </Link>

      <Button title="Iniciar sesión" onPress={handleSignIn} loading={loading} />

      <View style={styles.footer}>
        <Text style={styles.footerText}>¿No tienes cuenta?</Text>
        <Link href="/sign-up" replace style={styles.link}>
          Crear cuenta
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  forgot: {
    alignSelf: 'flex-end',
    color: colors.primary,
    fontSize: fontSize.caption + 1,
    fontWeight: '600',
    paddingVertical: spacing.xs,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  footerText: {
    color: colors.textMuted,
    fontSize: fontSize.body,
  },
  link: {
    color: colors.primary,
    fontSize: fontSize.body,
    fontWeight: '600',
  },
});
