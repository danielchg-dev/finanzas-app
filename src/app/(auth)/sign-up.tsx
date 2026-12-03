import { Link, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AuthHeader } from '@/components/auth-header';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { getAuthErrorMessage, getAuthRedirectUrl, isValidEmail, validatePassword } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors, fontSize, spacing } from '@/theme';

type FieldErrors = { name?: string; email?: string; password?: string; confirm?: string };

export default function SignUpScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSignUp() {
    const errors: FieldErrors = {};
    if (!name.trim()) errors.name = 'Escribe tu nombre.';
    if (!isValidEmail(email)) errors.email = 'Escribe un correo válido.';
    const passwordError = validatePassword(password);
    if (passwordError) errors.password = passwordError;
    if (confirm !== password) errors.confirm = 'Las contraseñas no coinciden.';
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length) return;

    const cleanEmail = email.trim().toLowerCase();
    setLoading(true);
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: { full_name: name.trim() },
        emailRedirectTo: getAuthRedirectUrl(),
      },
    });
    setLoading(false);

    if (signUpError) {
      setError(getAuthErrorMessage(signUpError));
      return;
    }
    // Si Supabase pide confirmar el correo no hay sesión todavía.
    // Si no lo pide, la sesión cambia y la app abre el inicio sola.
    if (!data.session) setSentTo(cleanEmail);
  }

  if (sentTo) {
    return (
      <Screen centered>
        <AuthHeader
          title="Revisa tu correo"
          subtitle={`Te enviamos un enlace a ${sentTo} para confirmar tu cuenta. Ábrelo desde este dispositivo.`}
        />
        <Notice
          tone="info"
          message="Si no lo ves en unos minutos, revisa la carpeta de spam o correo no deseado."
        />
        <Button
          title="Volver a iniciar sesión"
          variant="secondary"
          onPress={() => router.replace('/sign-in')}
        />
      </Screen>
    );
  }

  return (
    <Screen centered>
      <AuthHeader title="Crea tu cuenta" subtitle="Empieza a controlar tus gastos e ingresos." />

      {!!error && <Notice message={error} />}

      <TextField
        label="Nombre"
        value={name}
        onChangeText={setName}
        error={fieldErrors.name}
        placeholder="¿Cómo te llamas?"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        maxLength={80}
      />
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
      />
      <TextField
        label="Contraseña"
        value={password}
        onChangeText={setPassword}
        error={fieldErrors.password}
        placeholder="Mínimo 8 caracteres, letras y números"
        isPassword
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <TextField
        label="Confirmar contraseña"
        value={confirm}
        onChangeText={setConfirm}
        error={fieldErrors.confirm}
        placeholder="Repite la contraseña"
        isPassword
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={handleSignUp}
      />

      <Button title="Crear cuenta" onPress={handleSignUp} loading={loading} />

      <View style={styles.footer}>
        <Text style={styles.footerText}>¿Ya tienes cuenta?</Text>
        <Link href="/sign-in" replace style={styles.link}>
          Inicia sesión
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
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
