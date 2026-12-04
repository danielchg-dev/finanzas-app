import {
  dayInMonth,
  describeDebtPlan,
  describeInstallment,
  getInstallmentStatus,
  monthlyRate,
  paidPercent,
  simulatePayoff,
} from '@/lib/debts';

beforeAll(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 3, 10, 0));
});

afterAll(() => {
  jest.useRealTimers();
});

describe('monthlyRate', () => {
  it('usa la tasa mensual tal cual', () => {
    expect(monthlyRate(2, 'monthly')).toBeCloseTo(0.02, 6);
  });

  it('convierte la efectiva anual (E.A.) a mensual', () => {
    // 26,82 % E.A. es casi 2 % mensual
    expect(monthlyRate(26.82, 'annual')).toBeCloseTo(0.02, 3);
    expect(monthlyRate(12, 'annual')).toBeCloseTo(0.009489, 5);
  });

  it('sin tasa es 0', () => {
    expect(monthlyRate(null, null)).toBe(0);
    expect(monthlyRate(0, 'monthly')).toBe(0);
  });
});

describe('simulatePayoff', () => {
  it('sin intereses divide el saldo entre la cuota', () => {
    expect(simulatePayoff(1_000_000, 200_000, 0)).toEqual({ months: 5, totalInterest: 0 });
    expect(simulatePayoff(1_000_000, 300_000, 0)).toEqual({ months: 4, totalInterest: 0 });
  });

  it('con intereses tarda más y suma lo que se paga de más', () => {
    expect(simulatePayoff(1_000_000, 200_000, 0.02)).toEqual({ months: 6, totalInterest: 64_538 });
    expect(simulatePayoff(3_000_000, 150_000, monthlyRate(26.82, 'annual'))).toEqual({
      months: 26,
      totalInterest: 869_449,
    });
  });

  it('es null si la cuota no cubre ni los intereses', () => {
    expect(simulatePayoff(1_000_000, 20_000, 0.02)).toBeNull();
    expect(simulatePayoff(1_000_000, 10_000, 0.02)).toBeNull();
  });

  it('una deuda saldada no tiene cuotas', () => {
    expect(simulatePayoff(0, 100_000, 0.02)).toEqual({ months: 0, totalInterest: 0 });
  });
});

describe('paidPercent', () => {
  it('cuenta los cargos dentro del total', () => {
    expect(paidPercent(500_000, 1_000_000, 0)).toBe(50);
    expect(paidPercent(500_000, 900_000, 100_000)).toBe(50);
  });
});

describe('dayInMonth', () => {
  it('usa el último día en meses cortos', () => {
    expect(dayInMonth('2027-02-10', 31)).toBe('2027-02-28');
    expect(dayInMonth('2026-12-03', 15)).toBe('2026-12-15');
  });
});

describe('getInstallmentStatus', () => {
  const base = { direction: 'owe' as const, payment_day: 15, last_payment_on: null, start_date: '2026-06-01' };

  it('sin día de pago no hay estado', () => {
    expect(getInstallmentStatus({ ...base, payment_day: null }, '2026-12-03')).toBeNull();
  });

  it('dice cuándo vence la cuota de este mes', () => {
    expect(getInstallmentStatus(base, '2026-12-03')).toEqual({ kind: 'due', date: '2026-12-15', days: 12 });
  });

  it('marca pendiente la cuota si se pasó el día sin abonar', () => {
    expect(getInstallmentStatus({ ...base, payment_day: 1 }, '2026-12-03')).toEqual({
      kind: 'overdue',
      date: '2026-12-01',
    });
  });

  it('no marca pendiente si la deuda empezó después de ese día', () => {
    expect(getInstallmentStatus({ ...base, payment_day: 1, start_date: '2026-12-02' }, '2026-12-03')).toEqual({
      kind: 'due',
      date: '2027-01-01',
      days: 29,
    });
  });

  it('si ya abonó este mes, la próxima es el otro mes', () => {
    expect(getInstallmentStatus({ ...base, last_payment_on: '2026-12-02' }, '2026-12-03')).toEqual({
      kind: 'paid',
      next: '2027-01-15',
    });
  });
});

describe('describeInstallment', () => {
  it('habla de cuotas si debo y de pagos si me deben', () => {
    expect(describeInstallment({ kind: 'due', date: '2026-12-03', days: 0 }, 'owe')).toBe('La cuota vence hoy');
    expect(describeInstallment({ kind: 'due', date: '2026-12-08', days: 5 }, 'owed')).toBe('El pago vence en 5 días');
    expect(describeInstallment({ kind: 'due', date: '2026-12-15', days: 12 }, 'owe')).toBe(
      'Próxima cuota: 15 de diciembre'
    );
    expect(describeInstallment({ kind: 'overdue', date: '2026-12-01' }, 'owe')).toBe(
      'Cuota pendiente del 1 de diciembre'
    );
    expect(describeInstallment({ kind: 'paid', next: '2027-01-15' }, 'owe')).toBe(
      'Ya abonaste este mes · el próximo, 15 de enero de 2027'
    );
  });
});

describe('describeDebtPlan', () => {
  const debt = {
    direction: 'owe' as const,
    balance: 1_000_000,
    installment: 200_000,
    interest_rate: 2,
    rate_period: 'monthly' as const,
  };

  it('dice cuántas cuotas faltan, hasta cuándo y cuánto de intereses', () => {
    expect(describeDebtPlan(debt, '2026-12-03')).toBe(
      'Con cuotas de $200.000 terminas en 6 cuotas (mayo de 2027) y pagas cerca de $64.538 de intereses'
    );
  });

  it('avisa si la cuota no cubre los intereses', () => {
    expect(describeDebtPlan({ ...debt, installment: 15_000 }, '2026-12-03')).toBe(
      'Con cuotas de $15.000 no alcanzas a cubrir los intereses (cerca de $20.000 al mes)'
    );
  });

  it('sin cuota muestra lo que falta y los intereses del mes', () => {
    expect(describeDebtPlan({ ...debt, installment: null }, '2026-12-03')).toBe(
      'Te quedan $1.000.000: cerca de $20.000 de intereses al mes'
    );
    expect(describeDebtPlan({ ...debt, installment: null, interest_rate: null, rate_period: null }, '2026-12-03')).toBe(
      'Te quedan $1.000.000 por pagar'
    );
  });

  it('cubre deudas saldadas y lo que me deben', () => {
    expect(describeDebtPlan({ ...debt, balance: 0 }, '2026-12-03')).toBe('¡Deuda saldada!');
    expect(describeDebtPlan({ ...debt, direction: 'owed', balance: 300_000 }, '2026-12-03')).toBe(
      'Te faltan por recibir $300.000'
    );
  });
});
