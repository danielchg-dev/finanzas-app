import {
  formatAmountInput,
  formatCompactMoney,
  formatMoney,
  formatPercent,
  parseAmountInput,
} from '@/lib/format';

describe('formatMoney', () => {
  it('separa miles con punto y no muestra decimales en pesos', () => {
    expect(formatMoney(1234567)).toBe('$1.234.567');
    expect(formatMoney(1500.4)).toBe('$1.500');
    expect(formatMoney(0)).toBe('$0');
  });

  it('pone el signo menos antes del símbolo', () => {
    expect(formatMoney(-50000)).toBe('-$50.000');
  });

  it('no muestra "-$0" cuando el valor redondea a cero', () => {
    expect(formatMoney(-0.4)).toBe('$0');
  });

  it('agrega "+" solo si se pide y el valor es positivo', () => {
    expect(formatMoney(20000, { showPlus: true })).toBe('+$20.000');
    expect(formatMoney(0, { showPlus: true })).toBe('$0');
    expect(formatMoney(-20000, { showPlus: true })).toBe('-$20.000');
  });

  it('usa dos decimales con coma en otras monedas', () => {
    expect(formatMoney(1234.5, { currency: 'USD' })).toBe('$1.234,50');
  });
});

describe('formatAmountInput / parseAmountInput', () => {
  it('muestra lo que se escribe con separador de miles', () => {
    expect(formatAmountInput(null)).toBe('');
    expect(formatAmountInput(1234567)).toBe('1.234.567');
  });

  it('lee solo los dígitos', () => {
    expect(parseAmountInput('1.234.567')).toBe(1234567);
    expect(parseAmountInput('$ 50.000')).toBe(50000);
    expect(parseAmountInput('abc')).toBeNull();
    expect(parseAmountInput('')).toBeNull();
  });

  it('quita ceros a la izquierda y limita a 12 dígitos', () => {
    expect(parseAmountInput('0005')).toBe(5);
    expect(parseAmountInput('0')).toBe(0);
    expect(parseAmountInput('1234567890123456')).toBe(123456789012);
  });
});

describe('formatCompactMoney', () => {
  it('usa "mil" y "M" para montos grandes', () => {
    expect(formatCompactMoney(500)).toBe('$500');
    expect(formatCompactMoney(850000)).toBe('$850 mil');
    expect(formatCompactMoney(1200000)).toBe('$1,2 M');
    expect(formatCompactMoney(2000000)).toBe('$2 M');
    expect(formatCompactMoney(15000000)).toBe('$15 M');
  });

  it('no muestra "1000 mil" al redondear', () => {
    expect(formatCompactMoney(999600)).toBe('$1 M');
  });

  it('mantiene el signo', () => {
    expect(formatCompactMoney(-850000)).toBe('-$850 mil');
  });
});

describe('formatPercent', () => {
  it('redondea y deja un espacio antes del %', () => {
    expect(formatPercent(45.6)).toBe('46 %');
    expect(formatPercent(0)).toBe('0 %');
  });
});
