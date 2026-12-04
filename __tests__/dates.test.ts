import {
  addDays,
  addMonths,
  formatDayLabel,
  formatMonthLabel,
  formatMonthName,
  formatShortMonth,
  isSameMonth,
  monthRange,
  parseISODate,
  startOfMonth,
  toISODate,
  todayISO,
} from '@/lib/dates';

describe('fechas como texto AAAA-MM-DD', () => {
  it('convierte en ambos sentidos sin correrse de día', () => {
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(toISODate(parseISODate('2026-12-31'))).toBe('2026-12-31');
  });

  it('usa la hora local: un gasto a las 11 p. m. sigue siendo de ese día', () => {
    expect(toISODate(new Date(2026, 11, 3, 23, 30))).toBe('2026-12-03');
  });

  it('suma días cruzando meses y años', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('meses', () => {
  it('calcula el primer y último día, incluso en año bisiesto', () => {
    expect(monthRange(new Date(2026, 11, 1))).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(monthRange(new Date(2028, 1, 1))).toEqual({ start: '2028-02-01', end: '2028-02-29' });
    expect(monthRange(new Date(2026, 1, 1))).toEqual({ start: '2026-02-01', end: '2026-02-28' });
  });

  it('avanza y retrocede meses desde el día 1', () => {
    expect(toISODate(addMonths(new Date(2026, 0, 1), -1))).toBe('2025-12-01');
    expect(toISODate(addMonths(new Date(2026, 11, 1), 1))).toBe('2027-01-01');
    expect(toISODate(startOfMonth(new Date(2026, 11, 17)))).toBe('2026-12-01');
  });

  it('compara meses', () => {
    expect(isSameMonth(new Date(2026, 11, 1), new Date(2026, 11, 31))).toBe(true);
    expect(isSameMonth(new Date(2026, 11, 1), new Date(2025, 11, 1))).toBe(false);
  });

  it('escribe los nombres en español', () => {
    const december = new Date(2026, 11, 1);
    expect(formatMonthLabel(december)).toBe('Diciembre 2026');
    expect(formatMonthName(december)).toBe('diciembre');
    expect(formatShortMonth(december)).toBe('dic');
  });
});

describe('formatDayLabel', () => {
  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 3, 10, 0));
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it('dice "Hoy" y "Ayer"', () => {
    expect(todayISO()).toBe('2026-12-03');
    expect(formatDayLabel('2026-12-03')).toBe('Hoy');
    expect(formatDayLabel('2026-12-02')).toBe('Ayer');
  });

  it('muestra día de la semana y fecha', () => {
    expect(formatDayLabel('2026-12-01')).toBe('Martes 1 de diciembre');
  });

  it('agrega el año si no es el actual', () => {
    expect(formatDayLabel('2025-12-25')).toBe('Jueves 25 de diciembre de 2025');
  });
});
