export type PickedFile = { name: string; bytes: Uint8Array };

/** Tamaño máximo del extracto: suficiente para miles de movimientos. */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** Abre el selector de archivos del navegador y devuelve el contenido, o null si se canceló. */
export function pickStatementFile(): Promise<PickedFile | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,.txt,.tsv,text/csv,text/plain,application/vnd.ms-excel,.xls,.xlsx';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      if (file.size > MAX_FILE_BYTES) return reject(new Error('too_large'));
      try {
        resolve({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
      } catch (error) {
        reject(error);
      }
    };
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}
