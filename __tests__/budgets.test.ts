import { budgetPercent, describeRemaining, getBudgetLevel, getCrossingMessage } from '@/lib/budgets';

describe('budgetPercent', () => {
  it('redondea y puede pasar de 100', () => {
    expect(budgetPercent(420000, 500000)).toBe(84);
    expect(budgetPercent(115000, 100000)).toBe(115);
  });

  it('no divide entre cero', () => {
    expect(budgetPercent(1000, 0)).toBe(0);
  });
});

describe('getBudgetLevel', () => {
  it('está bien por debajo del aviso', () => {
    expect(getBudgetLevel(79999, 100000, 80)).toBe('ok');
  });

  it('avisa justo al llegar al porcentaje', () => {
    expect(getBudgetLevel(80000, 100000, 80)).toBe('warning');
  });

  it('gastar exactamente el tope no es pasarse', () => {
    expect(getBudgetLevel(100000, 100000, 80)).toBe('warning');
  });

  it('se pasa al superar el tope', () => {
    expect(getBudgetLevel(100001, 100000, 80)).toBe('over');
  });

  it('con aviso al 100 % solo cambia al llegar al tope', () => {
    expect(getBudgetLevel(99000, 100000, 100)).toBe('ok');
    expect(getBudgetLevel(100000, 100000, 100)).toBe('warning');
  });
});

describe('describeRemaining', () => {
  it('dice cuánto queda o cuánto se pasó', () => {
    expect(describeRemaining(420000, 500000)).toBe('Te quedan $80.000');
    expect(describeRemaining(500000, 500000)).toBe('Te quedan $0');
    expect(describeRemaining(115000, 100000)).toBe('Te pasaste por $15.000');
  });
});

describe('getCrossingMessage', () => {
  const transporte = { category_name: 'Transporte', budget_amount: 100000, alert_threshold: 80 };

  it('avisa cuando el gasto cruza el porcentaje de aviso', () => {
    expect(getCrossingMessage({ ...transporte, spent: 90000 }, 30000)).toEqual({
      title: 'Vas en el 90 % de Transporte',
      message: 'Llevas $90.000 de $100.000 este mes. Te quedan $10.000.',
    });
  });

  it('no repite el aviso si ya estaba por encima', () => {
    expect(getCrossingMessage({ ...transporte, spent: 95000 }, 5000)).toBeNull();
  });

  it('avisa al pasarse del tope', () => {
    expect(getCrossingMessage({ ...transporte, spent: 115000 }, 20000)).toEqual({
      title: 'Te pasaste del presupuesto de Transporte',
      message: 'Llevas $115.000 de $100.000 este mes. Te pasaste por $15.000.',
    });
  });

  it('avisa que se pasó aunque salte directo desde "bien"', () => {
    expect(getCrossingMessage({ ...transporte, spent: 150000 }, 100000)?.title).toBe(
      'Te pasaste del presupuesto de Transporte'
    );
  });

  it('no dice nada mientras vaya bien', () => {
    expect(getCrossingMessage({ ...transporte, spent: 50000 }, 10000)).toBeNull();
  });

  it('acepta montos que llegan como texto desde la base de datos', () => {
    const fromDatabase = { ...transporte, budget_amount: '100000.00', spent: '90000.00' } as unknown as {
      category_name: string;
      budget_amount: number;
      spent: number;
      alert_threshold: number;
    };
    expect(getCrossingMessage(fromDatabase, 30000)?.title).toBe('Vas en el 90 % de Transporte');
  });
});
