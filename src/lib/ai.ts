import { FunctionsHttpError } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '@/lib/supabase';

/** Cuántas consultas de IA tiene cada usuario al día (igual que en la función `ai`). */
export const AI_DAILY_LIMIT = 30;

export type AIResult<T> = ({ ok: true } & T & { remaining: number | null }) | { ok: false; code: string; message: string };

/**
 * Llama a la función de IA (supabase/functions/ai). Nunca lanza: devuelve `ok: false` con un mensaje
 * en español listo para mostrar.
 */
export async function callAI<T extends object>(action: string, payload: Record<string, unknown> = {}): Promise<AIResult<T>> {
  try {
    const { data, error } = await supabase.functions.invoke('ai', { body: { action, ...payload } });
    if (error) {
      if (error instanceof FunctionsHttpError) {
        const body = await error.context.json().catch(() => null);
        if (body?.message) return { ok: false, code: String(body.error ?? 'error'), message: String(body.message) };
      }
      return { ok: false, code: 'network', message: 'No pudimos conectar con la IA. Revisa tu conexión e intenta de nuevo.' };
    }
    return { ok: true, ...(data as T & { remaining: number | null }) };
  } catch {
    return { ok: false, code: 'network', message: 'No pudimos conectar con la IA. Revisa tu conexión e intenta de nuevo.' };
  }
}

/** Texto corto con las consultas que quedan hoy, o null si no aplica. */
export function describeRemaining(remaining: number | null | undefined) {
  if (remaining === null || remaining === undefined) return null;
  if (remaining === 0) return 'Ya usaste todas tus consultas de IA de hoy.';
  if (remaining === 1) return 'Te queda 1 consulta de IA hoy.';
  return `Te quedan ${remaining} consultas de IA hoy.`;
}

/* ------------------------------------------------------------------ */
/* Recibos                                                             */
/* ------------------------------------------------------------------ */

export type ReceiptData = {
  amount: number | null;
  date: string | null;
  description: string | null;
  category_id: string | null;
};

export type PickedImage = { base64: string; mime: string };

/** Ancho máximo de la foto que se envía: suficiente para leer un recibo y liviana para subir. */
const MAX_WIDTH = 1280;

/**
 * Toma una foto con la cámara o la elige de la galería, y la reduce para enviarla.
 * Devuelve null si el usuario canceló; lanza un Error con mensaje en español si no hay permiso.
 */
export async function pickReceiptImage(source: 'camera' | 'library'): Promise<PickedImage | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new Error('Necesitamos permiso para usar la cámara. Actívalo en los ajustes del celular.');
    }
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;

  const context = ImageManipulator.manipulate(asset.uri);
  if (asset.width > MAX_WIDTH) context.resize({ width: MAX_WIDTH });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
  if (!saved.base64) throw new Error('No pudimos procesar la foto. Intenta con otra.');
  return { base64: saved.base64, mime: 'image/jpeg' };
}

export function readReceipt(image: PickedImage) {
  return callAI<ReceiptData>('receipt', { image: image.base64, mime: image.mime });
}

/* ------------------------------------------------------------------ */
/* Categorizar                                                         */
/* ------------------------------------------------------------------ */

export type CategorizeItem = { id: string; text: string; type: 'expense' | 'income'; amount: number };

export function categorizeWithAI(items: CategorizeItem[]) {
  return callAI<{ results: { id: string; category_id: string }[] }>('categorize', { items });
}

/* ------------------------------------------------------------------ */
/* Asistente y resúmenes                                               */
/* ------------------------------------------------------------------ */

export type ChatMessage = { role: 'user' | 'assistant'; content: string };

export function askAssistant(messages: ChatMessage[]) {
  return callAI<{ reply: string }>('chat', { messages: messages.slice(-12) });
}

export type AISummary = {
  period: 'week' | 'month';
  from: string;
  to: string;
  income: number;
  expense: number;
  previous_expense: number;
  title: string;
  summary: string;
  highlights: string[];
  tips: string[];
  alerts: string[];
};

export function getSummary(period: 'week' | 'month', force = false) {
  return callAI<{ summary: AISummary; created_at: string; cached: boolean }>('summary', { period, force });
}
