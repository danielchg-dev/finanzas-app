import { router } from 'expo-router';
import { useState } from 'react';

import { AuthHeader } from '@/components/auth-header';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { getAuthErrorMessage, getAuthRedirectUrl, isValidEmail } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSend() {
    setError(null);
    if (!isValidEmail(email)) {
      setFieldError('Escribe un correo válido.');
      return;
    }
    setFieldError(null);

    setLoading(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: getAuthRedirectUrl(),
    });
    setLoading(false);

    if (resetError) setError(getAuthErrorMessage(resetError));
    else setSent(true);
  }

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/sign-in');
  }

  return (
    <Screen centered>
      <AuthHeader
        title="Recupera tu contraseña"
        subtitle="Te enviaremos un enlace para crear una contraseña nueva."
      />

      {!!error && <Notice message={error} />}

      {sent ? (
        <Notice
          tone="success"
          message="Si existe una cuenta con ese correo, te llegará un enlace en unos minutos. Ábrelo desde este dispositivo."
        />
      ) : (
        <>
          <TextField
            label="Correo"
            value={email}
            onChangeText={setEmail}
            error={fieldError}
            placeholder="tucorreo@ejemplo.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="send"
            onSubmitEditing={handleSend}
          />
          <Button title="Enviar enlace" onPress={handleSend} loading={loading} />
        </>
      )}

      <Button title="Volver" variant="ghost" onPress={goBack} />
    </Screen>
  );
}
