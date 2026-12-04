import {
  describeGoalPlan,
  getGoalStatus,
  goalPercent,
  goalRemaining,
  monthlyNeeded,
  monthsLeft,
  roundUpFriendly,
  targetDateIn,
} from '@/lib/goals';

// Creada el 1 de julio, para $1.200.000 al 30 de junio del año siguiente
const goal = (saved: number, target_date: string | null = '2027-06-30') => ({
  saved,
  target_amount: 1_200_000,
  target_date,
  created_at: new Date(2026, 6, 1, 9, 0).toISOString(),
});

beforeAll(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 3, 10, 0));
});

afterAll(() => {
  jest.useRealTimers();
});

describe('goalPercent y goalRemaining', () => {
  it('calcula el avance y lo que falta', () => {
    expect(goalPercent(300_000, 1_200_000)).toBe(25);
    expect(goalRemaining(300_000, 1_200_000)).toBe(900_000);
  });

  it('no deja lo que falta en negativo si se pasó de la meta', () => {
    expect(goalPercent(1_500_000, 1_200_000)).toBe(125);
    expect(goalRemaining(1_500_000, 1_200_000)).toBe(0);
  });
});

describe('monthsLeft', () => {
  it('cuenta el mes actual y el de la meta', () => {
    expect(monthsLeft('2026-12-03', '2027-06-30')).toBe(7);
    expect(monthsLeft('2026-12-03', '2027-01-02')).toBe(2);
  });

  it('es 1 si la meta es este mes o ya pasó', () => {
    expect(monthsLeft('2026-12-03', '2026-12-31')).toBe(1);
    expect(monthsLeft('2026-12-03', '2026-10-15')).toBe(1);
  });
});

describe('roundUpFriendly y monthlyNeeded', () => {
  it('redondea hacia arriba a miles o a cientos', () => {
    expect(roundUpFriendly(183_334)).toBe(184_000);
    expect(roundUpFriendly(12_345)).toBe(12_400);
    expect(roundUpFriendly(0)).toBe(0);
  });

  it('reparte lo que falta entre los meses que quedan', () => {
    expect(monthlyNeeded(700_000, '2026-12-03', '2027-06-30')).toBe(100_000);
    expect(monthlyNeeded(1_000_000, '2026-12-03', '2027-06-30')).toBe(143_000);
  });
});

describe('getGoalStatus', () => {
  it('está cumplida si llegó al monto', () => {
    expect(getGoalStatus(goal(1_200_000), '2026-12-03')).toBe('completed');
  });

  it('sin fecha no puede ir atrasada', () => {
    expect(getGoalStatus(goal(0, null), '2026-12-03')).toBe('no_date');
  });

  it('se pasó la fecha si no se cumplió a tiempo', () => {
    expect(getGoalStatus(goal(500_000, '2026-11-30'), '2026-12-03')).toBe('overdue');
  });

  it('va al día si lleva lo esperado (con margen) y atrasada si no', () => {
    // Del 1 de julio al 3 de diciembre pasaron 155 de 364 días: se esperaban ~$511.000
    expect(getGoalStatus(goal(520_000), '2026-12-03')).toBe('on_track');
    expect(getGoalStatus(goal(460_000), '2026-12-03')).toBe('on_track');
    expect(getGoalStatus(goal(400_000), '2026-12-03')).toBe('behind');
  });

  it('una meta recién creada va al día', () => {
    const fresh = { ...goal(0), created_at: new Date(2026, 11, 3, 8, 0).toISOString() };
    expect(getGoalStatus(fresh, '2026-12-03')).toBe('on_track');
  });
});

describe('describeGoalPlan', () => {
  it('dice cuánto ahorrar al mes', () => {
    expect(describeGoalPlan(goal(500_000), '2026-12-03')).toBe('Ahorra $100.000 al mes hasta el 30 de junio de 2027');
  });

  it('en el último mes dice cuánto falta', () => {
    expect(describeGoalPlan(goal(1_000_000, '2026-12-31'), '2026-12-03')).toBe(
      'Te faltan $200.000 para el 31 de diciembre'
    );
  });

  it('cubre metas cumplidas, sin fecha y vencidas', () => {
    expect(describeGoalPlan(goal(1_300_000), '2026-12-03')).toBe('¡Meta cumplida!');
    expect(describeGoalPlan(goal(200_000, null), '2026-12-03')).toBe('Te faltan $1.000.000');
    expect(describeGoalPlan(goal(200_000, '2026-11-30'), '2026-12-03')).toBe(
      'La fecha ya pasó: te faltan $1.000.000'
    );
  });
});

describe('targetDateIn', () => {
  it('da el último día del mes N, contando el actual', () => {
    expect(targetDateIn('2026-12-03', 3)).toBe('2027-02-28');
    expect(targetDateIn('2026-12-03', 12)).toBe('2027-11-30');
    expect(targetDateIn('2026-11-30', 3)).toBe('2027-01-31');
  });

  it('cuadra con los meses que quedan para aportar', () => {
    expect(monthsLeft('2026-12-03', targetDateIn('2026-12-03', 6))).toBe(6);
    expect(monthsLeft('2026-12-03', targetDateIn('2026-12-03', 12))).toBe(12);
  });
});
