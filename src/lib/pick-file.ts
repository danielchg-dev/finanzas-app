import { File } from 'expo-file-system';

export type PickedFile = { name: string; bytes: Uint8Array };

/** Tamaño máximo del extracto: suficiente para miles de movimientos. */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** Abre el selector de archivos del teléfono y devuelve el contenido, o null si se canceló. */
export async function pickStatementFile(): Promise<PickedFile | null> {
  // Se aceptan todos los tipos: en Android los CSV llegan con tipos MIME muy distintos según la app
  const picked = await File.pickFileAsync({ mimeTypes: '*/*' });
  if (picked.canceled) return null;
  const file = picked.result;
  if (file.size > MAX_FILE_BYTES) throw new Error('too_large');
  return { name: file.name, bytes: await file.bytes() };
}
