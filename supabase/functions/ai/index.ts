// Función de IA de la app: categorizar movimientos, leer recibos, asistente y resúmenes.
// Usa modelos gratuitos de OpenRouter (https://openrouter.ai). La llave va en el secreto OPENROUTER_API_KEY.
// Cada usuario tiene un cupo diario de usos (DAILY_LIMIT); los resúmenes se guardan un día para no gastarlo.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const DAILY_LIMIT = 30;
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const TIMEOUT_MS = 55_000;

/**
 * Modelos gratuitos, en orden de preferencia. Se pueden cambiar con secretos sin tocar el código.
 * Primero los que responden directo y aceptan modo JSON; "openrouter/free" (elige uno al azar) va de último.
 */
const TEXT_MODELS = envList('OPENROUTER_TEXT_MODELS', [
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'baidu/ernie-5.5-flash-preview:free',
  'openrouter/free',
]);
const VISION_MODELS = envList('OPENROUTER_VISION_MODELS', [
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'particle-ai/particle-1:free',
]);
/** Cuántos modelos se le pasan a OpenRouter en cada intento para que salte al siguiente si uno falla. */
const MODELS_PER_REQUEST = 3;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function envList(name: string, fallback: string[]) {
  const value = Deno.env.get(name);
  const list = value ? value.split(',').map((s) => s.trim()).filter(Boolean) : [];
  return list.length ? list : fallback;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

/** Error que se le muestra al usuario tal cual (en español) con un código para la app. */
class AppError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
    public refund = false
  ) {
    super(message);
  }
}

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

function todayBogota() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
}

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function money(value: number) {
  return `$${Math.round(value).toLocaleString('es-CO')}`;
}

function cleanText(value: unknown, max: number) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** Saca el primer objeto JSON de la respuesta del modelo (algunos lo envuelven en texto o en ```json). */
function extractJson(text: string): Record<string, unknown> | null {
  const clean = text.replace(/<think>[\s\S]*?<\/think>/g, '');
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(clean.slice(start, end + 1));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* OpenRouter                                                          */
/* ------------------------------------------------------------------ */

type ChatContent = string | ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[];
type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: ChatContent };

type CompleteOptions = {
  vision?: boolean;
  maxTokens?: number;
  models?: string[];
  timeoutMs?: number;
  /** Pide al modelo que responda en modo JSON (si lo soporta). */
  json?: boolean;
};

/**
 * Hace la consulta y, si la respuesta llega vacía o no sirve (algunos modelos gratuitos se gastan los tokens
 * "pensando" o responden con texto suelto), la repite una vez empezando por el siguiente modelo de la lista.
 */
async function withFallback<T>(
  messages: ChatMessage[],
  options: CompleteOptions,
  accept: (text: string) => T | null
): Promise<T | null> {
  const started = Date.now();
  const models = options.models ?? (options.vision ? VISION_MODELS : TEXT_MODELS);
  const orders = [models, [...models.slice(1), models[0]]];
  for (const [attempt, order] of orders.entries()) {
    const remaining = TIMEOUT_MS * 2 - (Date.now() - started);
    if (attempt > 0 && remaining < 20_000) break;
    const isLast = attempt === orders.length - 1;
    let result: { text: string; model: string; finish: string };
    try {
      result = await request(messages, { ...options, models: order, timeoutMs: Math.min(TIMEOUT_MS, remaining) });
    } catch (error) {
      if (error instanceof AppError && error.code === 'empty' && !isLast) continue;
      throw error;
    }
    const value = accept(result.text);
    if (value !== null) return value;
    console.error('Respuesta inválida', result.model, result.finish, result.text.slice(0, 600));
  }
  return null;
}

async function complete(messages: ChatMessage[], options: CompleteOptions = {}) {
  const text = await withFallback(messages, options, (t) => t || null);
  if (!text) throw new AppError('unavailable', 'La IA no respondió. Intenta de nuevo en un momento.', 502, true);
  return text;
}

/** Pide una respuesta en JSON y devuelve el objeto, o null si ningún intento dio un JSON válido. */
function completeJson(messages: ChatMessage[], options: CompleteOptions = {}) {
  return withFallback(messages, { ...options, json: true }, extractJson);
}

async function request(
  messages: ChatMessage[],
  { vision = false, maxTokens = 1500, models: chosen, timeoutMs = TIMEOUT_MS, json: jsonMode = false }: CompleteOptions
) {
  const apiKey = Deno.env.get('OPENROUTER_API_KEY');
  if (!apiKey) {
    throw new AppError('not_configured', 'La IA todavía no está configurada. Intenta más tarde.', 503, true);
  }
  const models = (chosen ?? (vision ? VISION_MODELS : TEXT_MODELS)).slice(0, MODELS_PER_REQUEST);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(OPENROUTER_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'X-Title': 'Finanzas',
      },
      body: JSON.stringify({
        model: models[0],
        models,
        messages,
        max_tokens: maxTokens,
        temperature: 0.3,
        // Los modelos que "piensan" gastan tokens razonando: que piensen poco y no lo devuelvan
        reasoning: { effort: 'low', exclude: true },
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    });
    if (response.status === 429) {
      throw new AppError(
        'busy',
        'La IA gratuita está muy ocupada o llegó a su límite de hoy. Intenta en un rato.',
        503,
        true
      );
    }
    if (!response.ok) {
      console.error('OpenRouter', response.status, (await response.text()).slice(0, 500));
      throw new AppError('unavailable', 'La IA no respondió. Intenta de nuevo en un momento.', 502, true);
    }
    const data = await response.json();
    const text: unknown = data?.choices?.[0]?.message?.content;
    const model = String(data?.model ?? '');
    const finish = String(data?.choices?.[0]?.finish_reason ?? '');
    if (typeof text !== 'string' || !text.trim()) {
      console.error('Respuesta vacía', model, finish, JSON.stringify(data?.error ?? '').slice(0, 300));
      throw new AppError('empty', 'La IA no respondió. Intenta de nuevo en un momento.', 502, true);
    }
    return { text: text.replace(/<think>[\s\S]*?<\/think>/g, '').trim(), model, finish };
  } catch (error) {
    if (error instanceof AppError) throw error;
    const timedOut = error instanceof DOMException && error.name === 'AbortError';
    console.error('OpenRouter', error);
    throw new AppError(
      'unavailable',
      timedOut ? 'La IA se demoró demasiado. Intenta de nuevo.' : 'No pudimos conectar con la IA. Intenta de nuevo.',
      502,
      true
    );
  } finally {
    clearTimeout(timeout);
  }
}

/* ------------------------------------------------------------------ */
/* Datos del usuario                                                   */
/* ------------------------------------------------------------------ */

type Category = { id: string; name: string; kind: string };

async function loadCategories(db: SupabaseClient) {
  const { data, error } = await db.from('categories').select('id, name, kind').eq('is_archived', false).order('name');
  if (error) throw new AppError('data', 'No pudimos leer tus categorías.', 500);
  return (data ?? []) as Category[];
}

type Tx = {
  type: string;
  amount: number;
  occurred_on: string;
  note: string | null;
  category_id: string | null;
  trip_id: string | null;
};

async function loadTransactions(db: SupabaseClient, from: string, to: string) {
  const { data, error } = await db
    .from('transactions')
    .select('type, amount, occurred_on, note, category_id, trip_id')
    .gte('occurred_on', from)
    .lte('occurred_on', to)
    .order('occurred_on', { ascending: false })
    .limit(3000);
  if (error) throw new AppError('data', 'No pudimos leer tus movimientos.', 500);
  return (data ?? []).map((t) => ({ ...t, amount: Number(t.amount) })) as Tx[];
}

function totals(txs: Tx[], categoryName: (id: string | null) => string) {
  let income = 0;
  let expense = 0;
  const byCategory = new Map<string, number>();
  for (const t of txs) {
    if (t.type === 'income') income += t.amount;
    if (t.type === 'expense') {
      expense += t.amount;
      const name = categoryName(t.category_id);
      byCategory.set(name, (byCategory.get(name) ?? 0) + t.amount);
    }
  }
  const categories = [...byCategory].sort((a, b) => b[1] - a[1]);
  return { income, expense, categories, count: txs.length };
}

/** Foto de las finanzas del usuario en texto corto, para darle contexto al modelo. */
async function financeSnapshot(db: SupabaseClient, today: string) {
  const monthStart = `${today.slice(0, 8)}01`;
  const prevMonthStart = (() => {
    const d = new Date(`${monthStart}T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - 1);
    return d.toISOString().slice(0, 10);
  })();
  const threeMonthsAgo = (() => {
    const d = new Date(`${monthStart}T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - 2);
    return d.toISOString().slice(0, 10);
  })();

  const [categories, txs, accounts, balances, budgets, goals, debts, recurring, trips] = await Promise.all([
    loadCategories(db),
    loadTransactions(db, threeMonthsAgo, today),
    db.from('accounts').select('id, name, type, is_archived'),
    db.from('account_balances').select('account_id, balance'),
    db.rpc('budget_status', { p_month: today }),
    db.from('goal_summaries').select('name, saved, target_amount, target_date, is_archived'),
    db.from('debt_summaries').select('name, direction, balance, installment, is_archived'),
    db.from('recurring_transactions').select('name, type, amount, next_due, is_active'),
    db.from('trip_summaries').select('name, start_date, end_date, budget, my_spent, is_archived'),
  ]);

  const categoryById = new Map(categories.map((c) => [c.id, c.name]));
  const categoryName = (id: string | null) => (id ? (categoryById.get(id) ?? 'Sin categoría') : 'Sin categoría');
  const balanceById = new Map((balances.data ?? []).map((b) => [b.account_id, Number(b.balance)]));
  const lines: string[] = [`Hoy es ${today}. Moneda: pesos colombianos (COP).`];

  const activeAccounts = (accounts.data ?? []).filter((a) => !a.is_archived);
  if (activeAccounts.length) {
    const total = activeAccounts.reduce((s, a) => s + (balanceById.get(a.id) ?? 0), 0);
    lines.push(
      `Cuentas (saldo total ${money(total)}): ` +
        activeAccounts.map((a) => `${a.name} ${money(balanceById.get(a.id) ?? 0)}`).join('; ')
    );
  }

  for (const [label, from, to] of [
    ['Este mes (hasta hoy)', monthStart, today],
    ['Mes pasado', prevMonthStart, addDays(monthStart, -1)],
    ['Hace dos meses', threeMonthsAgo, addDays(prevMonthStart, -1)],
  ] as const) {
    const t = totals(
      txs.filter((x) => x.occurred_on >= from && x.occurred_on <= to),
      categoryName
    );
    lines.push(
      `${label}: ingresos ${money(t.income)}, gastos ${money(t.expense)}` +
        (t.categories.length
          ? `. Gastos por categoría: ${t.categories.slice(0, 10).map(([n, v]) => `${n} ${money(v)}`).join(', ')}`
          : '')
    );
  }

  const budgetRows = (budgets.data ?? []) as { category_name: string; budget_amount: number; spent: number }[];
  if (budgetRows.length) {
    lines.push(
      'Presupuestos de este mes: ' +
        budgetRows
          .map((b) => `${b.category_name} ${money(Number(b.spent))} de ${money(Number(b.budget_amount))}`)
          .join('; ')
    );
  }

  const openGoals = (goals.data ?? []).filter((g) => !g.is_archived);
  if (openGoals.length) {
    lines.push(
      'Metas de ahorro: ' +
        openGoals
          .map(
            (g) =>
              `${g.name} ${money(Number(g.saved))} de ${money(Number(g.target_amount))}` +
              (g.target_date ? ` para ${g.target_date}` : '')
          )
          .join('; ')
    );
  }

  const openDebts = (debts.data ?? []).filter((d) => !d.is_archived && Number(d.balance) > 0);
  if (openDebts.length) {
    lines.push(
      'Deudas: ' +
        openDebts
          .map(
            (d) =>
              `${d.name} (${d.direction === 'owe' ? 'debe' : 'le deben'}) ${money(Number(d.balance))}` +
              (d.installment ? `, cuota ${money(Number(d.installment))}` : '')
          )
          .join('; ')
    );
  }

  const upcoming = (recurring.data ?? []).filter(
    (r) => r.is_active && r.next_due && r.next_due <= addDays(today, 30)
  );
  if (upcoming.length) {
    lines.push(
      'Pagos recurrentes de los próximos 30 días: ' +
        upcoming.map((r) => `${r.name} ${money(Number(r.amount))} el ${r.next_due}`).join('; ')
    );
  }

  const activeTrips = (trips.data ?? []).filter((t) => !t.is_archived && t.end_date && t.end_date >= addDays(today, -7));
  if (activeTrips.length) {
    lines.push(
      'Viajes (no cuentan en los presupuestos del mes): ' +
        activeTrips
          .map(
            (t) =>
              `${t.name} del ${t.start_date} al ${t.end_date}, lleva ${money(Number(t.my_spent))}` +
              (t.budget ? ` de ${money(Number(t.budget))}` : '')
          )
          .join('; ')
    );
  }

  const recent = txs.filter((t) => t.type !== 'transfer').slice(0, 25);
  if (recent.length) {
    lines.push(
      'Últimos movimientos: ' +
        recent
          .map(
            (t) =>
              `${t.occurred_on} ${t.type === 'income' ? '+' : '-'}${money(t.amount)} ${categoryName(t.category_id)}` +
              (t.note ? ` (${cleanText(t.note, 60)})` : '')
          )
          .join('; ')
    );
  }

  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Acciones                                                            */
/* ------------------------------------------------------------------ */

const PERSONA =
  'Eres el asistente de finanzas personales de una app colombiana. Hablas en español de Colombia, de tú, ' +
  'con frases cortas y claras, sin tecnicismos. Los valores son en pesos colombianos y se escriben como $1.250.000. ' +
  'Nunca inventes cifras: usa solo los datos que te dan. No recomiendes productos de inversión, acciones, ' +
  'criptomonedas ni entidades específicas; si te lo piden, explica que no eres un asesor financiero certificado ' +
  'y da solo ideas generales.';

async function categorize(db: SupabaseClient, body: Record<string, unknown>) {
  const items = Array.isArray(body.items) ? body.items.slice(0, 150) : [];
  const clean = items
    .map((item: Record<string, unknown>) => ({
      id: cleanText(item?.id, 80),
      text: cleanText(item?.text, 140),
      type: item?.type === 'income' ? 'income' : 'expense',
      amount: Number(item?.amount) || 0,
    }))
    .filter((item) => item.id && item.text);
  if (!clean.length) throw new AppError('invalid', 'No hay movimientos para categorizar.');

  const categories = await loadCategories(db);
  const list = (kind: string) => categories.filter((c) => c.kind === kind);
  const expense = list('expense');
  const income = list('income');

  const prompt =
    'Clasifica cada movimiento bancario de una persona en Colombia en una de sus categorías. ' +
    'Usa la descripción (comercio, concepto) para decidir. Si de verdad no hay pista, usa la categoría "Otros" ' +
    'del tipo que corresponda.\n\n' +
    `Categorías de gasto:\n${expense.map((c, i) => `G${i}: ${c.name}`).join('\n')}\n\n` +
    `Categorías de ingreso:\n${income.map((c, i) => `I${i}: ${c.name}`).join('\n')}\n\n` +
    `Movimientos:\n${clean
      .map((item, i) => `${i}: [${item.type === 'income' ? 'ingreso' : 'gasto'}] ${item.text} (${money(item.amount)})`)
      .join('\n')}\n\n` +
    'Responde SOLO con JSON así, un elemento por movimiento, usando G para gastos e I para ingresos: ' +
    '{"r":[{"m":0,"c":"G3"},{"m":1,"c":"I0"}]}';

  const parsed = await completeJson([{ role: 'user', content: prompt }], { maxTokens: 8000 });
  const rows = Array.isArray(parsed?.r) ? parsed.r : [];
  const results: { id: string; category_id: string }[] = [];
  for (const row of rows as Record<string, unknown>[]) {
    const index = Number(row?.m);
    const code = typeof row?.c === 'string' ? row.c.trim().toUpperCase() : '';
    const item = clean[index];
    if (!item || !/^[GI]\d+$/.test(code)) continue;
    const pool = code[0] === 'G' ? expense : income;
    const category = pool[Number(code.slice(1))];
    // Solo se acepta una categoría del mismo tipo del movimiento
    if (category && category.kind === item.type) results.push({ id: item.id, category_id: category.id });
  }
  if (!results.length) {
    throw new AppError('unavailable', 'La IA no dio una respuesta válida. Intenta de nuevo.', 502, true);
  }
  return { results };
}

async function readReceipt(db: SupabaseClient, body: Record<string, unknown>) {
  const image = typeof body.image === 'string' ? body.image.replace(/^data:[^,]+,/, '') : '';
  const mime = typeof body.mime === 'string' && /^image\/(jpeg|png|webp)$/.test(body.mime) ? body.mime : 'image/jpeg';
  if (!image) throw new AppError('invalid', 'No llegó la foto del recibo.');
  if (image.length > 6_000_000) throw new AppError('invalid', 'La foto es muy pesada. Toma una más cerca del recibo.');

  const today = todayBogota();
  const expense = (await loadCategories(db)).filter((c) => c.kind === 'expense');
  const prompt =
    `Esta es la foto de un recibo, factura o comprobante de pago de Colombia. Hoy es ${today}.\n` +
    'Extrae: el TOTAL pagado en pesos (número entero, sin puntos ni signos; en Colombia el punto separa miles), ' +
    'la fecha de la compra (AAAA-MM-DD; si no aparece usa null), el nombre del comercio, una descripción corta ' +
    'de la compra (máximo 6 palabras) y la categoría más adecuada de esta lista:\n' +
    expense.map((c, i) => `${i}: ${c.name}`).join('\n') +
    '\n\nSi la imagen no es un recibo o no se lee el total, usa "total": null.\n' +
    'Responde SOLO con JSON así: {"total":45900,"fecha":"2026-12-03","comercio":"Éxito","descripcion":"Mercado de la semana","categoria":2}';

  const parsed = await completeJson(
    [
      {
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: `data:${mime};base64,${image}` } },
        ],
      },
    ],
    { vision: true, maxTokens: 4000 }
  );
  if (!parsed) throw new AppError('unavailable', 'La IA no pudo leer el recibo. Intenta de nuevo.', 502, true);

  const total = Math.round(Number(String(parsed.total ?? '').replace(/[^\d.]/g, '')));
  const date = typeof parsed.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.fecha) ? parsed.fecha : null;
  const category = expense[Number(parsed.categoria)];
  const merchant = cleanText(parsed.comercio, 40);
  const description = cleanText(parsed.descripcion, 60);
  return {
    amount: Number.isFinite(total) && total > 0 && total < 1_000_000_000 ? total : null,
    // Fechas absurdas (futuras o de hace más de un año) se ignoran
    date: date && date <= today && date >= addDays(today, -366) ? date : null,
    description: [merchant, description].filter(Boolean).join(' · ').slice(0, 80) || null,
    category_id: category?.id ?? null,
  };
}

async function chat(db: SupabaseClient, body: Record<string, unknown>) {
  const history = (Array.isArray(body.messages) ? body.messages : [])
    .slice(-12)
    .map((m: Record<string, unknown>) => ({
      role: m?.role === 'assistant' ? ('assistant' as const) : ('user' as const),
      content: cleanText(m?.content, 2000),
    }))
    .filter((m) => m.content);
  if (!history.length || history[history.length - 1].role !== 'user') {
    throw new AppError('invalid', 'Escribe tu pregunta.');
  }

  const snapshot = await financeSnapshot(db, todayBogota());
  const system =
    `${PERSONA}\n\nResponde preguntas sobre las finanzas del usuario con base en estos datos, que son los únicos que ` +
    'tienes. Son los datos del usuario, no tuyos: háblale de "tus cuentas", "tus presupuestos", nunca "mis". ' +
    'Si algo no está en los datos, dilo. Responde en texto plano (sin markdown, sin asteriscos ni ' +
    'encabezados); para listas usa "• " al inicio de cada línea. Sé breve: máximo unas 8 líneas salvo que te ' +
    `pidan más detalle.\n\nDATOS DEL USUARIO:\n${snapshot}`;

  const reply = await complete([{ role: 'system', content: system }, ...history], { maxTokens: 4000 });
  return { reply: reply.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').slice(0, 4000) };
}

/** El resumen que ya se generó hoy, si existe (no gasta cupo). */
async function cachedSummary(db: SupabaseClient, period: 'week' | 'month') {
  const { data } = await db
    .from('ai_summaries')
    .select('content, created_at')
    .eq('period', period)
    .eq('generated_on', todayBogota())
    .maybeSingle();
  return data ? { summary: data.content, created_at: data.created_at, cached: true } : null;
}

async function summary(db: SupabaseClient, userId: string, body: Record<string, unknown>) {
  const period = body.period === 'month' ? 'month' : 'week';
  const today = todayBogota();

  const from = period === 'week' ? addDays(today, -6) : `${today.slice(0, 8)}01`;
  const days = Math.round((Date.parse(today) - Date.parse(from)) / 86_400_000) + 1;
  const prevFrom = period === 'week' ? addDays(from, -7) : (() => {
    const d = new Date(`${from}T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - 1);
    return d.toISOString().slice(0, 10);
  })();
  const prevTo = [addDays(prevFrom, days - 1), addDays(from, -1)].sort()[0];

  const [categories, current, previous, snapshot] = await Promise.all([
    loadCategories(db),
    loadTransactions(db, from, today),
    loadTransactions(db, prevFrom, prevTo),
    financeSnapshot(db, today),
  ]);
  if (!current.some((t) => t.type !== 'transfer')) {
    throw new AppError(
      'no_data',
      period === 'week'
        ? 'No tienes movimientos en los últimos 7 días. Registra algunos y vuelve.'
        : 'Aún no tienes movimientos este mes. Registra algunos y vuelve.'
    );
  }
  const categoryById = new Map(categories.map((c) => [c.id, c.name]));
  const categoryName = (id: string | null) => (id ? (categoryById.get(id) ?? 'Sin categoría') : 'Sin categoría');
  const now = totals(current, categoryName);
  const before = totals(previous, categoryName);
  const biggest = current
    .filter((t) => t.type === 'expense')
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)
    .map((t) => `${t.occurred_on} ${money(t.amount)} ${categoryName(t.category_id)}${t.note ? ` (${cleanText(t.note, 50)})` : ''}`);

  const label = period === 'week' ? 'los últimos 7 días' : 'este mes hasta hoy';
  const prompt =
    `Haz un resumen de las finanzas del usuario en ${label} (${from} a ${today}), comparado con el periodo ` +
    `anterior de la misma duración (${prevFrom} a ${prevTo}).\n\n` +
    `Periodo actual: ingresos ${money(now.income)}, gastos ${money(now.expense)}, ${now.count} movimientos. ` +
    `Gastos por categoría: ${now.categories.map(([n, v]) => `${n} ${money(v)}`).join(', ') || 'ninguno'}.\n` +
    `Gastos más grandes: ${biggest.join('; ') || 'ninguno'}.\n` +
    `Periodo anterior: ingresos ${money(before.income)}, gastos ${money(before.expense)}. ` +
    `Gastos por categoría: ${before.categories.map(([n, v]) => `${n} ${money(v)}`).join(', ') || 'ninguno'}.\n\n` +
    `Contexto general:\n${snapshot}\n\n` +
    'Responde SOLO con JSON así:\n' +
    '{"titulo":"frase corta que resuma cómo le fue","resumen":"2 o 3 frases",' +
    '"puntos":["3 a 5 datos concretos con cifras (qué subió, qué bajó, en qué se fue más la plata)"],' +
    '"consejos":["2 o 3 consejos prácticos y específicos para sus datos"],' +
    '"alertas":["solo si hay algo para cuidar: presupuestos pasados o cerca del límite, pagos o cuotas que vienen, ' +
    'gastos fuera de lo normal; si no hay, lista vacía"]}';

  const parsed = await completeJson([{ role: 'system', content: PERSONA }, { role: 'user', content: prompt }], {
    maxTokens: 6000,
  });
  const list = (value: unknown, max: number) =>
    (Array.isArray(value) ? value : []).map((v) => cleanText(v, 300)).filter(Boolean).slice(0, max);
  const content = {
    period,
    from,
    to: today,
    income: now.income,
    expense: now.expense,
    previous_expense: before.expense,
    title: cleanText(parsed?.titulo, 120),
    summary: cleanText(parsed?.resumen, 600),
    highlights: list(parsed?.puntos, 5),
    tips: list(parsed?.consejos, 3),
    alerts: list(parsed?.alertas, 4),
  };
  if (!content.title && !content.summary && !content.highlights.length) {
    throw new AppError('unavailable', 'La IA no dio una respuesta válida. Intenta de nuevo.', 502, true);
  }

  // Se guarda (o reemplaza) el resumen de hoy
  await db.from('ai_summaries').delete().eq('period', period).eq('generated_on', today);
  const { data: saved } = await db
    .from('ai_summaries')
    .insert({ user_id: userId, period, generated_on: today, content })
    .select('created_at')
    .single();
  return { summary: content, created_at: saved?.created_at ?? new Date().toISOString(), cached: false };
}

/* ------------------------------------------------------------------ */
/* Entrada                                                             */
/* ------------------------------------------------------------------ */

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method', message: 'Método no permitido.' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const authorization = req.headers.get('Authorization') ?? '';

  // Cliente con la sesión del usuario: todas las lecturas respetan sus permisos (RLS)
  const db = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: userData } = await db.auth.getUser(authorization.replace(/^Bearer\s+/i, ''));
  const user = userData?.user;
  if (!user) return json({ error: 'auth', message: 'Tu sesión expiró. Vuelve a entrar.' }, 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid', message: 'Solicitud inválida.' }, 400);
  }
  const action = body.action;
  if (!['categorize', 'receipt', 'chat', 'summary'].includes(String(action))) {
    return json({ error: 'invalid', message: 'Acción desconocida.' }, 400);
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  // Un resumen ya generado hoy no gasta cupo
  if (action === 'summary' && !body.force) {
    const cached = await cachedSummary(db, body.period === 'month' ? 'month' : 'week');
    if (cached) return json({ ...cached, remaining: null });
  }

  const { data: remaining, error: quotaError } = await admin.rpc('consume_ai_quota', {
    p_user_id: user.id,
    p_limit: DAILY_LIMIT,
  });
  if (quotaError) {
    console.error('quota', quotaError);
    return json({ error: 'unavailable', message: 'No pudimos usar la IA en este momento. Intenta de nuevo.' }, 500);
  }
  if (remaining < 0) {
    return json(
      {
        error: 'limit',
        message: `Ya usaste tus ${DAILY_LIMIT} consultas de IA de hoy. Mañana tienes ${DAILY_LIMIT} nuevas.`,
      },
      429
    );
  }

  try {
    const result =
      action === 'categorize'
        ? await categorize(db, body)
        : action === 'receipt'
          ? await readReceipt(db, body)
          : action === 'chat'
            ? await chat(db, body)
            : await summary(db, user.id, body);
    return json({ ...result, remaining });
  } catch (error) {
    const appError =
      error instanceof AppError ? error : new AppError('unavailable', 'Algo falló con la IA. Intenta de nuevo.', 500, true);
    if (!(error instanceof AppError)) console.error(error);
    // Si no hubo respuesta útil, el uso no cuenta
    await admin.rpc('release_ai_quota', { p_user_id: user.id });
    return json({ error: appError.code, message: appError.message }, appError.status);
  }
});
