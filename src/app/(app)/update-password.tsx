import { router } from 'expo-router';
import { useState } from 'react';

import { AuthHeader } from '@/components/auth-header';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { getAuthErrorMessage, validatePassword } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export default function UpdatePasswordScreen() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirm?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSave() {
    const errors: typeof fieldErrors = {};
    const passwordError = validatePassword(password);
    if (passwordError) errors.password = passwordError;
    if (confirm !== password) errors.confirm = 'Las contraseñas no coinciden.';
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length) return;

    setLoading(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (updateError) setError(getAuthErrorMessage(updateError));
    else setDone(true);
  }

  if (done) {
    return (
      <Screen centered>
        <AuthHeader title="Contraseña actualizada" />
        <Notice tone="success" message="Ya puedes usar tu nueva contraseña." />
        <Button title="Ir al inicio" onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  return (
    <Screen centered>
      <AuthHeader title="Nueva contraseña" subtitle="Escribe la contraseña que quieres usar de ahora en adelante." />

      {!!error && <Notice message={error} />}

      <TextField
        label="Nueva contraseña"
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
        onSubmitEditing={handleSave}
      />

      <Button title="Guardar contraseña" onPress={handleSave} loading={loading} />
    </Screen>
  );
}
