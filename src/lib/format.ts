/** Separa miles con punto: 1234567 → "1.234.567". */
function groupThousands(digits: string) {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

type MoneyOptions = {
  currency?: string;
  /** Agrega "+" a los valores positivos (útil para ingresos). */
  showPlus?: boolean;
};

/** Formato de dinero colombiano: $1.234.567 (COP sin decimales). */
export function formatMoney(value: number, { currency = 'COP', showPlus = false }: MoneyOptions = {}) {
  const decimals = currency === 'COP' ? 0 : 2;
  const [integer, fraction] = Math.abs(value).toFixed(decimals).split('.');
  const body = `$${groupThousands(integer)}${fraction ? `,${fraction}` : ''}`;
  if (value < 0 && Number(integer + (fraction ?? '')) !== 0) return `-${body}`;
  return showPlus && value > 0 ? `+${body}` : body;
}

/** Texto que se muestra mientras se escribe un monto: "1234567" → "1.234.567". */
export function formatAmountInput(value: number | null) {
  return value === null ? '' : groupThousands(String(Math.trunc(value)));
}

/** Lo que escribe el usuario → número (solo dígitos, máximo 12). */
export function parseAmountInput(text: string): number | null {
  const digits = text.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12);
  return digits ? Number(digits) : null;
}

/** Monto corto para gráficas: $850 mil, $1,2 M. */
export function formatCompactMoney(value: number) {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const thousands = Math.round(abs / 1_000);
  if (thousands >= 1_000) {
    const millions = (abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1).replace('.', ',').replace(/,0$/, '');
    return `${sign}$${millions} M`;
  }
  if (abs >= 1_000) return `${sign}$${thousands} mil`;
  return formatMoney(value);
}

/** Porcentaje entero con espacio, como se escribe en español: "45 %". */
export function formatPercent(value: number) {
  return `${Math.round(value)} %`;
}
