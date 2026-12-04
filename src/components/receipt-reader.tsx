import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { describeRemaining, pickReceiptImage, readReceipt, type ReceiptData } from '@/lib/ai';
import { colors, fontSize, spacing } from '@/theme';

type ReceiptReaderProps = {
  /** Se llama con lo que la IA leyó del recibo. */
  onRead: (data: ReceiptData) => void;
};

/** Tarjeta para tomar o elegir la foto de un recibo y llenar el formulario con lo que lee la IA. */
export function ReceiptReader({ onRead }: ReceiptReaderProps) {
  const [busy, setBusy] = useState<'camera' | 'library' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function handlePick(source: 'camera' | 'library') {
    setError(null);
    setDone(null);
    setBusy(source);
    try {
      const image = await pickReceiptImage(source);
      if (!image) return;
      const result = await readReceipt(image);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onRead(result);
      const remaining = describeRemaining(result.remaining);
      setDone(`Listo: revisa los datos antes de guardar.${remaining ? ` ${remaining}` : ''}`);
    } catch (pickError) {
      setError(pickError instanceof Error ? pickError.message : 'No pudimos abrir la foto. Intenta de nuevo.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Ionicons name="sparkles" size={18} color={colors.primary} />
        <Text style={styles.title}>Leer un recibo con IA</Text>
      </View>
      <Text style={styles.text}>Toma una foto de la factura o el recibo y llenamos el monto, la fecha y la categoría.</Text>
      <View style={styles.buttons}>
        <View style={styles.button}>
          <Button
            title="Tomar foto"
            variant="secondary"
            onPress={() => handlePick('camera')}
            loading={busy === 'camera'}
            disabled={!!busy}
          />
        </View>
        <View style={styles.button}>
          <Button
            title="Galería"
            variant="secondary"
            onPress={() => handlePick('library')}
            loading={busy === 'library'}
            disabled={!!busy}
          />
        </View>
      </View>
      {!!busy && <Text style={styles.hint}>Leyendo el recibo… puede tardar unos segundos.</Text>}
      {!!error && <Notice message={error} />}
      {!!done && <Notice tone="success" message={done} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '600',
  },
  text: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  button: {
    flex: 1,
  },
  hint: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
  },
});
