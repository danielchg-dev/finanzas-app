import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { describeRemaining, getSummary, type AISummary } from '@/lib/ai';
import { formatShortDate } from '@/lib/dates';
import { formatMoney, formatPercent } from '@/lib/format';
import { colors, fontSize, spacing } from '@/theme';

type Period = AISummary['period'];

const PERIODS = [
  { value: 'week', label: 'Esta semana', color: colors.text, softColor: colors.surfaceRaised },
  { value: 'month', label: 'Este mes', color: colors.text, softColor: colors.surfaceRaised },
] as const;

type Loaded =
  | { ok: true; summary: AISummary; createdAt: string; remaining: number | null }
  | { ok: false; code: string; message: string };

export default function SummaryScreen() {
  const [period, setPeriod] = useState<Period>('week');
  const [results, setResults] = useState<Partial<Record<Period, Loaded>>>({});
  const [regenerating, setRegenerating] = useState(false);
  const [regenerateError, setRegenerateError] = useState<string | null>(null);
  const current = results[period];

  // Cargar el resumen del periodo la primera vez que se abre (si ya se generó hoy, no gasta consultas)
  useEffect(() => {
    if (results[period]) return;
    load(period, false).then((loaded) => setResults((prev) => ({ ...prev, [period]: loaded })));
  }, [period, results]);

  async function regenerate() {
    setRegenerating(true);
    const loaded = await load(period, true);
    setRegenerating(false);
    // Si falla al regenerar, se conserva el resumen anterior y se muestra el error aparte
    setResults((prev) => ({ ...prev, [period]: loaded.ok || !prev[period]?.ok ? loaded : prev[period] }));
    if (!loaded.ok) setRegenerateError(loaded.message);
    else setRegenerateError(null);
  }

  return (
    <Screen edges={HEADER_EDGES}>
      <SegmentedControl
        segments={PERIODS}
        value={period}
        onChange={(next) => {
          setPeriod(next);
          setRegenerateError(null);
        }}
        accessibilityLabel="Periodo del resumen"
      />

      {!current ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.muted}>Analizando tus movimientos… puede tardar unos segundos.</Text>
        </View>
      ) : !current.ok ? (
        <>
          <Notice tone={current.code === 'no_data' ? 'info' : 'error'} message={current.message} />
          {current.code === 'no_data' ? (
            <Button
              title="Registrar un movimiento"
              onPress={() => router.push({ pathname: '/transactions/new', params: { type: 'expense' } })}
            />
          ) : (
            <Button
              title="Intentar de nuevo"
              variant="secondary"
              onPress={() =>
                setResults((prev) => {
                  const next = { ...prev };
                  delete next[period];
                  return next;
                })
              }
            />
          )}
        </>
      ) : (
        <SummaryView
          summary={current.summary}
          createdAt={current.createdAt}
          remaining={current.remaining}
          regenerating={regenerating}
          regenerateError={regenerateError}
          onRegenerate={regenerate}
        />
      )}
    </Screen>
  );
}

async function load(period: Period, force: boolean): Promise<Loaded> {
  const result = await getSummary(period, force);
  if (!result.ok) return result;
  return { ok: true, summary: result.summary, createdAt: result.created_at, remaining: result.remaining };
}

type SummaryViewProps = {
  summary: AISummary;
  createdAt: string;
  remaining: number | null;
  regenerating: boolean;
  regenerateError: string | null;
  onRegenerate: () => void;
};

function SummaryView({ summary, createdAt, remaining, regenerating, regenerateError, onRegenerate }: SummaryViewProps) {
  const change = summary.previous_expense > 0 ? ((summary.expense - summary.previous_expense) / summary.previous_expense) * 100 : null;
  const generated = new Date(createdAt);
  const generatedText = `Generado a las ${generated.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })}`;
  const remainingText = describeRemaining(remaining);

  return (
    <>
      <Card style={styles.hero}>
        <Text style={styles.range}>
          {summary.from === summary.to
            ? formatShortDate(summary.from)
            : `Del ${formatShortDate(summary.from)} al ${formatShortDate(summary.to)}`}
        </Text>
        <Text style={styles.title}>{summary.title}</Text>
        <View style={styles.figures}>
          <Figure label="Ingresos" value={formatMoney(summary.income)} color={colors.success} />
          <Figure label="Gastos" value={formatMoney(summary.expense)} color={colors.danger} />
        </View>
        {change !== null && (
          <Text style={[styles.change, { color: change > 0 ? colors.danger : colors.success }]}>
            {Math.abs(change) < 1
              ? `Gastaste casi lo mismo que en el periodo anterior.`
              : `Gastaste ${formatPercent(Math.abs(change))} ${change > 0 ? 'más' : 'menos'} que en el periodo anterior.`}
          </Text>
        )}
        <Text style={styles.body}>{summary.summary}</Text>
      </Card>

      {summary.alerts.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Alertas</Text>
          {summary.alerts.map((alert, index) => (
            <Notice key={index} tone="warning" message={alert} />
          ))}
        </View>
      )}

      {summary.highlights.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Lo más importante</Text>
          <Card style={styles.list}>
            {summary.highlights.map((item, index) => (
              <ListItem key={index} icon="stats-chart" color={colors.info} text={item} />
            ))}
          </Card>
        </View>
      )}

      {summary.tips.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Consejos</Text>
          <Card style={styles.list}>
            {summary.tips.map((tip, index) => (
              <ListItem key={index} icon="bulb" color={colors.warning} text={tip} />
            ))}
          </Card>
        </View>
      )}

      <Button title="Preguntarle al asistente" variant="secondary" onPress={() => router.push('/ai/assistant')} />
      {!!regenerateError && <Notice message={regenerateError} />}
      <Button title="Generar de nuevo" variant="ghost" onPress={onRegenerate} loading={regenerating} />
      <Text style={styles.footnote}>
        {[generatedText, remainingText, 'La IA puede equivocarse; no es asesoría financiera profesional.']
          .filter(Boolean)
          .join(' · ')}
      </Text>
    </>
  );
}

function Figure({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.figure}>
      <Text style={styles.figureLabel}>{label}</Text>
      <Text style={[styles.figureValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

function ListItem({ icon, color, text }: { icon: 'bulb' | 'stats-chart'; color: string; text: string }) {
  return (
    <View style={styles.item}>
      <Ionicons name={icon} size={18} color={color} style={styles.itemIcon} />
      <Text style={styles.itemText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xl,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.body,
    textAlign: 'center',
  },
  hero: {
    gap: spacing.sm,
  },
  range: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.subtitle,
    fontWeight: '700',
  },
  figures: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  figure: {
    flex: 1,
    gap: 2,
  },
  figureLabel: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
  },
  figureValue: {
    fontSize: fontSize.subtitle,
    fontWeight: '700',
  },
  change: {
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  body: {
    color: colors.text,
    fontSize: fontSize.body,
    lineHeight: 23,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: fontSize.subtitle,
    fontWeight: '600',
  },
  list: {
    gap: spacing.md,
  },
  item: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  itemIcon: {
    marginTop: 2,
  },
  itemText: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.body,
    lineHeight: 22,
  },
  footnote: {
    color: colors.textSubtle,
    fontSize: 12,
    textAlign: 'center',
  },
});
