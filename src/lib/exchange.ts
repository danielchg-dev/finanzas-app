/**
 * Tasa de cambio de referencia (cuántos pesos vale una unidad de otra moneda).
 * Usa el servicio gratuito de ExchangeRate-API (https://www.exchangerate-api.com), que se actualiza una
 * vez al día y no necesita llave. Es una referencia: la tasa real de tu banco o casa de cambio puede variar.
 */
export const EXCHANGE_SOURCE = 'Tasa de referencia de ExchangeRate-API';

export async function fetchRateToCop(currency: string): Promise<number | null> {
  if (currency === 'COP') return 1;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(currency)}`, {
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data: { result?: string; rates?: Record<string, number> } = await response.json();
    const rate = data.result === 'success' ? data.rates?.COP : undefined;
    return typeof rate === 'number' && rate > 0 ? Math.round(rate * 100) / 100 : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
