import { router } from 'expo-router';
import { useState } from 'react';

import { AmountField } from '@/components/ui/amount-field';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/chip-group';
import { ColorPicker } from '@/components/ui/color-picker';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { supabase } from '@/lib/supabase';
import { accentColors } from '@/theme';
import {
  ACCOUNT_TYPE_ICONS,
  ACCOUNT_TYPE_LABELS,
  type Account,
  type AccountType,
} from '@/types/finance';

const TYPE_OPTIONS = (Object.keys(ACCOUNT_TYPE_LABELS) as AccountType[]).map((type) => ({
  value: type,
  label: ACCOUNT_TYPE_LABELS[type],
  icon: ACCOUNT_TYPE_ICONS[type],
}));

const NAME_PLACEHOLDERS: Record<AccountType, string> = {
  cash: 'Ej: Billetera',
  bank: 'Ej: Bancolombia ahorros',
  digital_wallet: 'Ej: Nequi',
  credit_card: 'Ej: Visa Davivienda',
  savings: 'Ej: Fondo de emergencia',
};

type AccountFormProps = {
  /** Cuenta a editar. Si no se pasa, se crea una nueva. */
  account?: Account;
};

/** Vuelve a la pantalla anterior, o a Cuentas si se abrió directo (por ejemplo, en la web). */
export function goBackToAccounts() {
  if (router.canGoBack()) router.back();
  else router.replace('/accounts');
}

export function AccountForm({ account }: AccountFormProps) {
  const isEditing = !!account;
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'bank');
  const [color, setColor] = useState(account?.color ?? accentColors[1]);
  // Las tarjetas guardan la deuda como saldo negativo; aquí se muestra en positivo
  const [amount, setAmount] = useState<number | null>(
    account ? Math.abs(Number(account.initial_balance)) || null : null
  );
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isCard = type === 'credit_card';

  async function handleSave() {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Escribe un nombre para la cuenta.');
      return;
    }
    if (trimmed.length > 60) {
      setNameError('Usa máximo 60 caracteres.');
      return;
    }
    setNameError(null);
    setError(null);
    setSaving(true);

    const values = {
      name: trimmed,
      type,
      color,
      icon: ACCOUNT_TYPE_ICONS[type],
      initial_balance: isCard ? -(amount ?? 0) : (amount ?? 0),
    };
    const { error: saveError } = isEditing
      ? await supabase.from('accounts').update(values).eq('id', account.id)
      : await supabase.from('accounts').insert(values);

    setSaving(false);
    if (saveError) {
      setError('No pudimos guardar la cuenta. Revisa tu conexión e intenta de nuevo.');
      return;
    }
    goBackToAccounts();
  }

  return (
    <>
      {!!error && <Notice message={error} />}

      <ChipGroup label="Tipo de cuenta" options={TYPE_OPTIONS} value={type} onChange={setType} />

      <TextField
        label="Nombre"
        value={name}
        onChangeText={(text) => {
          setName(text);
          if (nameError) setNameError(null);
        }}
        error={nameError}
        placeholder={NAME_PLACEHOLDERS[type]}
        maxLength={60}
        autoCapitalize="sentences"
        returnKeyType="done"
      />

      <AmountField
        label={isCard ? 'Deuda inicial de la tarjeta' : 'Saldo inicial'}
        value={amount}
        onChange={setAmount}
        hint={
          isCard
            ? 'Lo que debías en la tarjeta antes de empezar a registrar tus compras aquí.'
            : 'El dinero que tenías antes de empezar a registrar movimientos aquí.'
        }
      />

      <ColorPicker label="Color" value={color} onChange={setColor} />

      <Button title={isEditing ? 'Guardar cambios' : 'Crear cuenta'} onPress={handleSave} loading={saving} />
    </>
  );
}
