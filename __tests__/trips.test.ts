import {
  budgetPlan,
  describeBudgetPlan,
  describeTripStatus,
  formatCurrency,
  formatTripDates,
  getTripStatus,
  memberBalances,
  parseDecimalInput,
  simplifyDebts,
  spentByCategory,
  splitEqually,
  toCop,
} from '@/lib/trips';

beforeAll(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 3, 10, 0));
});

afterAll(() => {
  jest.useRealTimers();
});

describe('monedas', () => {
  it('muestra pesos como siempre y otras monedas con su código', () => {
    expect(formatCurrency(45000, 'COP')).toBe('$45.000');
    expect(formatCurrency(1234.5, 'USD')).toBe('1.234,50 USD');
    expect(formatCurrency(15000, 'CLP')).toBe('15.000 CLP');
  });

  it('lee decimales con coma o punto', () => {
    expect(parseDecimalInput('12,5')).toBe(12.5);
    expect(parseDecimalInput('3469.77')).toBe(3469.77);
    expect(parseDecimalInput('3469,7725', 4)).toBe(3469.7725);
    expect(parseDecimalInput('12,555')).toBeNull();
    expect(parseDecimalInput('0')).toBeNull();
    expect(parseDecimalInput('')).toBeNull();
  });

  it('convierte a pesos redondeando al peso', () => {
    expect(toCop(100, 4000)).toBe(400000);
    expect(toCop(12.5, 3469.77)).toBe(43372);
  });
});

describe('splitEqually', () => {
  it('reparte el sobrante para que la suma dé exacto', () => {
    expect(splitEqually(100, ['a', 'b', 'c'], 'USD')).toEqual([
      { member_id: 'a', amount: 33.34 },
      { member_id: 'b', amount: 33.33 },
      { member_id: 'c', amount: 33.33 },
    ]);
    expect(splitEqually(100000, ['a', 'b', 'c'], 'COP')).toEqual([
      { member_id: 'a', amount: 33334 },
      { member_id: 'b', amount: 33333 },
      { member_id: 'c', amount: 33333 },
    ]);
    expect(splitEqually(50, [], 'COP')).toEqual([]);
  });
});

describe('fechas del viaje', () => {
  const trip = { start_date: '2026-12-10', end_date: '2026-12-15' };

  it('dice si falta, va en curso o terminó', () => {
    expect(describeTripStatus(getTripStatus(trip, '2026-12-03'))).toBe('Empieza en 7 días');
    expect(describeTripStatus(getTripStatus(trip, '2026-12-09'))).toBe('Empieza mañana');
    expect(describeTripStatus(getTripStatus(trip, '2026-12-11'))).toBe('Día 2 de 6');
    expect(describeTripStatus(getTripStatus(trip, '2026-12-16'))).toBe('Terminó');
  });

  it('escribe las fechas cortas', () => {
    expect(formatTripDates(trip)).toBe('10 al 15 de diciembre');
    expect(formatTripDates({ start_date: '2026-12-28', end_date: '2027-01-03' })).toBe(
      '28 de diciembre al 3 de enero de 2027'
    );
    expect(formatTripDates({ start_date: '2026-12-28', end_date: '2026-12-28' })).toBe('28 de diciembre');
  });
});

describe('budgetPlan', () => {
  const trip = { start_date: '2026-12-10', end_date: '2026-12-15', budget: 3_000_000 };

  it('antes del viaje reparte el presupuesto en todos los días', () => {
    const plan = budgetPlan(trip, 600_000, '2026-12-03');
    expect(plan).toEqual({ remaining: 2_400_000, percent: 20, daysLeft: 6, perDay: 400_000 });
    expect(describeBudgetPlan(plan!)).toBe('Te quedan $2.400.000: unos $400.000 por día');
  });

  it('en el viaje reparte lo que queda en los días que faltan (incluido hoy)', () => {
    expect(budgetPlan(trip, 1_000_000, '2026-12-13')?.perDay).toBe(666_666);
  });

  it('avisa si se pasó y no hay plan sin presupuesto', () => {
    expect(describeBudgetPlan(budgetPlan(trip, 3_200_000, '2026-12-16')!)).toBe('Te pasaste por $200.000');
    expect(budgetPlan({ ...trip, budget: null }, 100, '2026-12-03')).toBeNull();
  });
});

describe('cuentas entre amigos', () => {
  const expenses = [
    { id: 'hotel', paid_by: 'yo', amount_cop: 900_000, category: 'lodging' },
    { id: 'cena', paid_by: 'ana', amount_cop: 300_000, category: 'food' },
  ];
  const shares = [
    { expense_id: 'hotel', member_id: 'yo', amount: 300_000 },
    { expense_id: 'hotel', member_id: 'ana', amount: 300_000 },
    { expense_id: 'hotel', member_id: 'luis', amount: 300_000 },
    { expense_id: 'cena', member_id: 'yo', amount: 100_000 },
    { expense_id: 'cena', member_id: 'ana', amount: 100_000 },
    { expense_id: 'cena', member_id: 'luis', amount: 100_000 },
  ];

  it('calcula cuánto debe o le deben a cada uno', () => {
    const balances = memberBalances(['yo', 'ana', 'luis'], expenses, shares, []);
    expect(Object.fromEntries(balances)).toEqual({ yo: 500_000, ana: -100_000, luis: -400_000 });
  });

  it('propone las mínimas transferencias para quedar a paz y salvo', () => {
    const balances = memberBalances(['yo', 'ana', 'luis'], expenses, shares, []);
    expect(simplifyDebts(balances)).toEqual([
      { from: 'luis', to: 'yo', amount: 400_000 },
      { from: 'ana', to: 'yo', amount: 100_000 },
    ]);
  });

  it('los pagos entre amigos bajan las deudas', () => {
    const balances = memberBalances(['yo', 'ana', 'luis'], expenses, shares, [
      { from_member: 'luis', to_member: 'yo', amount: 400_000 },
    ]);
    expect(simplifyDebts(balances)).toEqual([{ from: 'ana', to: 'yo', amount: 100_000 }]);
  });

  it('ignora diferencias de centavos', () => {
    expect(simplifyDebts(new Map([['a', 0.4], ['b', -0.4]]))).toEqual([]);
  });

  it('resume por categoría lo mío o lo del grupo', () => {
    expect(spentByCategory(expenses, shares, 'yo')).toEqual([
      { category: 'lodging', total: 300_000 },
      { category: 'food', total: 100_000 },
    ]);
    expect(spentByCategory(expenses, shares, null)).toEqual([
      { category: 'lodging', total: 900_000 },
      { category: 'food', total: 300_000 },
    ]);
  });
});
