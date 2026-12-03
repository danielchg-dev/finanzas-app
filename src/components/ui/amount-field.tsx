import { TextField } from '@/components/ui/text-field';
import { formatAmountInput, parseAmountInput } from '@/lib/format';

type AmountFieldProps = {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  error?: string | null;
  hint?: string;
};

/** Campo para montos en pesos: solo números y separador de miles automático. */
export function AmountField({ label, value, onChange, error, hint }: AmountFieldProps) {
  return (
    <TextField
      label={label}
      prefix="$"
      value={formatAmountInput(value)}
      onChangeText={(text) => onChange(parseAmountInput(text))}
      keyboardType="number-pad"
      inputMode="numeric"
      placeholder="0"
      error={error}
      hint={hint}
    />
  );
}
