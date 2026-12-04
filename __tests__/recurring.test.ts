import {
  describeDue,
  describeSchedule,
  getDueStatus,
  monthlyEquivalent,
  nextDueDate,
  suggestedPaymentDate,
  toFrequencyOption,
} from '@/lib/recurring';

const monthly = (anchor_day: number, interval_count = 1) =>
  ({ frequency: 'monthly', interval_count, anchor_day }) as const;

describe('nextDueDate', () => {
  it('avanza una semana o dos', () => {
    expect(nextDueDate('2026-12-03', { frequency: 'weekly', interval_count: 1, anchor_day: 3 })).toBe('2026-12-10');
    expect(nextDueDate('2026-12-28', { frequency: 'weekly', interval_count: 2, anchor_day: 28 })).toBe('2027-01-11');
  });

  it('avanza un mes conservando el día', () => {
    expect(nextDueDate('2026-12-05', monthly(5))).toBe('2027-01-05');
  });

  it('usa el último día en meses cortos sin correr la fecha', () => {
    expect(nextDueDate('2027-01-31', monthly(31))).toBe('2027-02-28');
    expect(nextDueDate('2027-02-28', monthly(31))).toBe('2027-03-31');
    expect(nextDueDate('2028-01-30', monthly(30))).toBe('2028-02-29');
  });

  it('avanza varios meses', () => {
    expect(nextDueDate('2026-11-15', monthly(15, 3))).toBe('2027-02-15');
    expect(nextDueDate('2026-08-31', monthly(31, 6))).toBe('2027-02-28');
  });

  it('avanza un año, incluso desde el 29 de febrero', () => {
    expect(nextDueDate('2026-03-15', { frequency: 'yearly', interval_count: 1, anchor_day: 15 })).toBe('2027-03-15');
    expect(nextDueDate('2028-02-29', { frequency: 'yearly', interval_count: 1, anchor_day: 29 })).toBe('2029-02-28');
  });
});

describe('estado del vencimiento', () => {
  const today = '2026-12-03';

  it('clasifica vencidos, de hoy, próximos y lejanos', () => {
    expect(getDueStatus('2026-12-01', today)).toBe('overdue');
    expect(getDueStatus('2026-12-03', today)).toBe('today');
    expect(getDueStatus('2026-12-10', today)).toBe('soon');
    expect(getDueStatus('2026-12-11', today)).toBe('later');
  });

  it('lo describe en palabras', () => {
    expect(describeDue('2026-11-28', today)).toBe('Venció hace 5 días');
    expect(describeDue('2026-12-02', today)).toBe('Venció ayer');
    expect(describeDue('2026-12-03', today)).toBe('Vence hoy');
    expect(describeDue('2026-12-04', today)).toBe('Vence mañana');
    expect(describeDue('2026-12-08', today)).toBe('En 5 días');
  });

  it('propone la fecha de vencimiento si ya pasó, o hoy si se paga antes', () => {
    expect(suggestedPaymentDate('2026-12-01', today)).toBe('2026-12-01');
    expect(suggestedPaymentDate('2026-12-05', today)).toBe(today);
  });
});

describe('describeSchedule', () => {
  it('explica cuándo se repite', () => {
    expect(describeSchedule({ ...monthly(5), next_due: '2026-12-05' })).toBe('Cada mes, el día 5');
    expect(describeSchedule({ ...monthly(31, 3), next_due: '2027-02-28' })).toBe('Cada 3 meses, el día 31');
    expect(
      describeSchedule({ frequency: 'weekly', interval_count: 2, anchor_day: 4, next_due: '2026-12-04' })
    ).toBe('Cada 2 semanas, los viernes');
    expect(
      describeSchedule({ frequency: 'yearly', interval_count: 1, anchor_day: 15, next_due: '2027-03-15' })
    ).toBe('Cada año, el 15 de marzo');
  });
});

describe('monthlyEquivalent', () => {
  it('lleva cualquier frecuencia a su valor mensual', () => {
    expect(monthlyEquivalent(100000, monthly(1))).toBe(100000);
    expect(monthlyEquivalent(300000, monthly(1, 3))).toBe(100000);
    expect(monthlyEquivalent(1200000, { frequency: 'yearly', interval_count: 1 })).toBe(100000);
    expect(monthlyEquivalent(12000, { frequency: 'weekly', interval_count: 1 })).toBe(52000);
  });
});

describe('toFrequencyOption', () => {
  it('encuentra la opción del formulario', () => {
    expect(toFrequencyOption('weekly', 2)).toBe('weekly-2');
    expect(toFrequencyOption('monthly', 5)).toBe('monthly-1');
  });
});
