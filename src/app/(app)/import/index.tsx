import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { LAST_ACCOUNT_KEY } from '@/components/transaction-form';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChipGroup } from '@/components/ui/chip-group';
import { toIconName } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES, Screen } from '@/components/ui/screen';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TextField } from '@/components/ui/text-field';
import { useAccounts } from '@/hooks/use-accounts';
import { useCategories } from '@/hooks/use-categories';
import { categorizeWithAI, describeRemaining } from '@/lib/ai';
import { confirmAction, showMessage } from '@/lib/confirm';
import { formatShortDate } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import {
  buildCategoryHistory,
  columnLabels,
  decodeBytes,
  detectFileKind,
  extractRows,
  findDuplicates,
  guessLayout,
  parseCSV,
  shouldInvertSign,
  suggestCategory,
  type ColumnMapping,
} from '@/lib/import';
import { pickStatementFile } from '@/lib/pick-file';
import { supabase } from '@/lib/supabase';
import { colors, fontSize, spacing } from '@/theme';

/** Máximo de movimientos por importación (lo mismo valida la base de datos). */
const MAX_ROWS = 2000;
/** Filas que se muestran en la vista previa; el resto se importa igual. */
const PREVIEW_ROWS = 150;

const VALUE_MODES = [
  { value: 'single', label: 'Una columna', color: colors.text, softColor: colors.surfaceRaised },
  { value: 'split', label: 'Débitos y créditos', color: colors.text, softColor: colors.surfaceRaised },
] as const;

const SIGN_MODES = [
  { value: 'normal', label: 'Gastos en negativo', color: colors.text, softColor: colors.surfaceRaised },
  { value: 'invert', label: 'Gastos en positivo', color: colors.text, softColor: colors.surfaceRaised },
] as const;

type Loaded = { fileName: string; rows: string[][] };
/** Clave con la que se guarda la categoría que propuso la IA para una descripción. */
const aiKey = (row: { type: string; description: string }) => `${row.type}|${row.description}`;
/** Máximo de descripciones distintas por consulta a la IA (lo mismo valida la función). */
const AI_BATCH = 150;
type Existing = { occurred_on: string; amount: number; type: string };
type ImportRecord = { id: string; file_name: string | null; row_count: number; created_at: string; account_id: string };

export default function ImportScreen() {
  const { accounts, isLoading: loadingAccounts } = useAccounts();
  const { categories, isLoading: loadingCategories } = useCategories();

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [headerRow, setHeaderRow] = useState(-1);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [invert, setInvert] = useState(false);
  const [showColumns, setShowColumns] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [keptDuplicates, setKeptDuplicates] = useState<Set<number>>(new Set());
  const [existing, setExisting] = useState<Existing[]>([]);
  const [history, setHistory] = useState<Map<string, string>>(new Map());
  const [imports, setImports] = useState<ImportRecord[]>([]);
  const [pasteText, setPasteText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'pick' | 'import' | 'ai' | `undo-${string}` | null>(null);
  const [aiCategories, setAiCategories] = useState<Map<string, string>>(new Map());
  const [aiNotice, setAiNotice] = useState<{ tone: 'error' | 'info' | 'success'; message: string } | null>(null);

  const activeAccounts = accounts.filter((account) => !account.is_archived);
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const categoriesById = new Map(categories.map((category) => [category.id, category]));

  const loadImports = useCallback(async () => {
    const { data } = await supabase
      .from('imports')
      .select('id, file_name, row_count, created_at, account_id')
      .order('created_at', { ascending: false })
      .limit(10);
    setImports(data ?? []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadImports();
    }, [loadImports])
  );

  // Cómo clasificó el usuario sus movimientos antes, para proponer la misma categoría
  useEffect(() => {
    supabase
      .from('transactions')
      .select('note, category_id, type')
      .not('note', 'is', null)
      .not('category_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1000)
      .then(({ data }) => setHistory(buildCategoryHistory(data ?? [])));
  }, []);

  // Proponer la última cuenta usada (o la primera activa)
  useEffect(() => {
    if (accountId || !activeAccounts.length) return;
    AsyncStorage.getItem(LAST_ACCOUNT_KEY).then((saved) => {
      setAccountId((current) => current ?? (activeAccounts.find((a) => a.id === saved) ?? activeAccounts[0]).id);
    });
  }, [activeAccounts, accountId]);

  const { rows: parsed, skipped } =
    loaded && mapping ? extractRows(loaded.rows, headerRow, mapping, { invertSign: invert }) : { rows: [], skipped: 0 };
  const firstDate = parsed.reduce<string | null>((min, r) => (!min || r.occurred_on < min ? r.occurred_on : min), null);
  const lastDate = parsed.reduce<string | null>((max, r) => (!max || r.occurred_on > max ? r.occurred_on : max), null);

  // Movimientos que ya están en la cuenta en esas fechas, para no repetirlos
  useEffect(() => {
    if (!accountId || !firstDate || !lastDate) return;
    let cancelled = false;
    (async () => {
      const all: Existing[] = [];
      for (let from = 0; ; from += 1000) {
        const { data } = await supabase
          .from('transactions')
          .select('occurred_on, amount, type')
          .eq('account_id', accountId)
          .gte('occurred_on', firstDate)
          .lte('occurred_on', lastDate)
          .range(from, from + 999);
        all.push(...(data ?? []).map((t) => ({ ...t, amount: Number(t.amount) })));
        if (!data || data.length < 1000) break;
      }
      if (!cancelled) setExisting(all);
    })();
    return () => {
      cancelled = true;
    };
  }, [accountId, firstDate, lastDate]);

  const duplicates = findDuplicates(parsed, existing);
  const isSelected = (line: number) => (duplicates.has(line) ? keptDuplicates.has(line) : !excluded.has(line));
  const selected = parsed.filter((row) => isSelected(row.line));
  const expenseTotal = selected.filter((r) => r.type === 'expense').reduce((sum, r) => sum + r.amount, 0);
  const incomeTotal = selected.filter((r) => r.type === 'income').reduce((sum, r) => sum + r.amount, 0);

  /** Categoría de una fila: la que propuso la IA o, si no, la de las reglas y el historial. */
  function categoryFor(row: (typeof parsed)[number]) {
    return aiCategories.get(aiKey(row)) ?? suggestCategory(row, categories, history);
  }

  /** Filas marcadas que quedaron en "Otros" (o sin categoría) y la IA aún no revisó. */
  const unclear = selected.filter((row) => {
    if (!row.description || aiCategories.has(aiKey(row))) return false;
    const id = categoryFor(row);
    const name = id ? categoriesById.get(id)?.name : undefined;
    return !name || name === 'Otros gastos' || name === 'Otros ingresos';
  });

  async function improveWithAI() {
    const unique = new Map<string, (typeof unclear)[number]>();
    for (const row of unclear) if (!unique.has(aiKey(row))) unique.set(aiKey(row), row);
    const batch = [...unique.entries()].slice(0, AI_BATCH);
    if (!batch.length) return;
    setAiNotice(null);
    setBusy('ai');
    const result = await categorizeWithAI(
      batch.map(([, row], index) => ({
        id: String(index),
        text: row.description,
        type: row.type,
        amount: row.amount,
      }))
    );
    setBusy(null);
    if (!result.ok) {
      setAiNotice({ tone: 'error', message: result.message });
      return;
    }
    const next = new Map(aiCategories);
    let improved = 0;
    batch.forEach(([key, row], index) => {
      const id = result.results.find((r) => r.id === String(index))?.category_id;
      const category = id ? categoriesById.get(id) : undefined;
      const valid = category && category.kind === row.type && !category.is_archived;
      // Aunque la IA no encuentre nada mejor, la marcamos como revisada para no volver a enviarla
      next.set(key, valid ? category.id : (suggestCategory(row, categories, history) ?? ''));
      if (valid && !category.name.startsWith('Otros')) improved += 1;
    });
    setAiCategories(next);
    const remaining = describeRemaining(result.remaining);
    setAiNotice({
      tone: improved ? 'success' : 'info',
      message:
        (improved === 0
          ? 'La IA no encontró categorías más claras para estos movimientos.'
          : improved === 1
            ? 'La IA clasificó 1 descripción que estaba en "Otros".'
            : `La IA clasificó ${improved} descripciones que estaban en "Otros".`) + (remaining ? ` ${remaining}` : ''),
    });
  }

  function toggleRow(line: number) {
    const update = (set: Set<number>) => {
      const next = new Set(set);
      if (next.has(line)) next.delete(line);
      else next.add(line);
      return next;
    };
    if (duplicates.has(line)) setKeptDuplicates(update);
    else setExcluded(update);
  }

  function loadText(fileName: string, text: string) {
    const rows = parseCSV(text);
    if (rows.length < 2) {
      setError('No encontramos movimientos en ese archivo. Revisa que sea el CSV de los movimientos de tu cuenta.');
      return;
    }
    const layout = guessLayout(rows);
    const nextMapping = layout.mapping ?? { date: 0, description: 1, amount: 2, debit: null, credit: null };
    setLoaded({ fileName, rows });
    setHeaderRow(layout.headerRow);
    setMapping(nextMapping);
    setInvert(layout.mapping ? shouldInvertSign(rows, layout.headerRow, nextMapping) : false);
    setShowColumns(!layout.mapping);
    setExcluded(new Set());
    setKeptDuplicates(new Set());
    setAiCategories(new Map());
    setAiNotice(null);
    setError(null);
  }

  async function handlePick() {
    setError(null);
    setBusy('pick');
    try {
      const file = await pickStatementFile();
      if (!file) return;
      const kind = detectFileKind(file.bytes);
      if (kind === 'xlsx' || kind === 'xls') {
        setError('Ese archivo es de Excel. Ábrelo en Excel o Google Sheets y guárdalo como CSV, o copia las filas y pégalas abajo.');
        return;
      }
      if (kind === 'pdf') {
        setError('Aún no podemos leer extractos en PDF. Busca en tu banca en línea la opción de descargar los movimientos en CSV o Excel.');
        return;
      }
      loadText(file.name, decodeBytes(file.bytes));
    } catch (pickError) {
      setError(
        pickError instanceof Error && pickError.message === 'too_large'
          ? 'El archivo es muy grande (máximo 5 MB). Descarga un rango de fechas más corto.'
          : 'No pudimos abrir el archivo. Intenta de nuevo.'
      );
    } finally {
      setBusy(null);
    }
  }

  function reset() {
    setLoaded(null);
    setMapping(null);
    setPasteText('');
    setError(null);
  }

  async function handleImport() {
    if (!accountId || !loaded) return;
    if (!selected.length) {
      setError('Elige al menos un movimiento para importar.');
      return;
    }
    if (selected.length > MAX_ROWS) {
      setError(`Se pueden importar hasta ${MAX_ROWS} movimientos a la vez. Descarga un rango de fechas más corto.`);
      return;
    }
    setError(null);
    setBusy('import');
    const payload = selected.map((row) => ({
      type: row.type,
      amount: row.amount,
      occurred_on: row.occurred_on,
      note: row.description || null,
      category_id: categoryFor(row) || null,
    }));
    const { error: importError } = await supabase.rpc('import_transactions', {
      p_account_id: accountId,
      p_file_name: loaded.fileName,
      p_rows: payload,
    });
    setBusy(null);
    if (importError) {
      setError('No pudimos importar los movimientos. Revisa tu conexión e intenta de nuevo.');
      return;
    }
    AsyncStorage.setItem(LAST_ACCOUNT_KEY, accountId);
    const count = selected.length;
    await showMessage(
      'Importación lista',
      `Se ${count === 1 ? 'agregó 1 movimiento' : `agregaron ${count} movimientos`} a ${accountsById.get(accountId)?.name ?? 'tu cuenta'}. Si algo quedó mal, puedes deshacerla aquí mismo.`
    );
    reset();
    loadImports();
  }

  async function handleUndo(record: ImportRecord) {
    const confirmed = await confirmAction({
      title: 'Deshacer importación',
      message: `Se borrarán los ${record.row_count} movimientos de "${record.file_name ?? 'texto pegado'}". Esto no se puede deshacer.`,
      confirmText: 'Borrar movimientos',
      destructive: true,
    });
    if (!confirmed) return;
    setError(null);
    setBusy(`undo-${record.id}`);
    const { error: deleteError } = await supabase.from('imports').delete().eq('id', record.id);
    setBusy(null);
    if (deleteError) setError('No pudimos deshacer la importación. Intenta de nuevo.');
    else loadImports();
  }

  if (loadingAccounts || loadingCategories) {
    return (
      <Screen edges={HEADER_EDGES} centered>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  if (!activeAccounts.length) {
    return (
      <Screen edges={HEADER_EDGES}>
        <Notice tone="info" message="Primero crea la cuenta a la que corresponde el extracto (por ejemplo, tu cuenta de ahorros)." />
        <Button title="Crear una cuenta" onPress={() => router.replace('/accounts/new')} />
      </Screen>
    );
  }

  /* ---------------------------- Paso 1: archivo ---------------------------- */
  if (!loaded || !mapping) {
    return (
      <Screen edges={HEADER_EDGES}>
        <Card style={styles.intro}>
          <Ionicons name="cloud-upload-outline" size={32} color={colors.primary} />
          <Text style={styles.introTitle}>Trae tus movimientos del banco</Text>
          <Text style={styles.introText}>
            En la banca en línea de tu banco busca la opción de descargar o exportar los movimientos en CSV. Si te
            lo dan en Excel, ábrelo y guárdalo como CSV. Revisas todo antes de importar y no se repite lo que ya
            registraste.
          </Text>
        </Card>

        {!!error && <Notice message={error} />}

        <Button title="Elegir archivo CSV" onPress={handlePick} loading={busy === 'pick'} />

        <TextField
          label="O pega las filas copiadas de Excel o Google Sheets"
          value={pasteText}
          onChangeText={setPasteText}
          placeholder={'Fecha\tDescripción\tValor\n30/11/2026\tÉxito\t-45.000'}
          multiline
          numberOfLines={5}
          style={styles.paste}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {!!pasteText.trim() && (
          <Button title="Leer filas pegadas" variant="secondary" onPress={() => loadText('Texto pegado', pasteText)} />
        )}

        {imports.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Importaciones recientes</Text>
            <Card flush>
              {imports.map((record, index) => (
                <Pressable
                  key={record.id}
                  onPress={() => handleUndo(record)}
                  disabled={!!busy}
                  accessibilityRole="button"
                  accessibilityLabel={`${record.file_name ?? 'Texto pegado'}, ${record.row_count} movimientos. Toca para deshacer.`}
                  style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}>
                  <Ionicons name="document-text-outline" size={22} color={colors.textMuted} />
                  <View style={styles.rowTexts}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {record.file_name ?? 'Texto pegado'}
                    </Text>
                    <Text style={styles.rowNote} numberOfLines={1}>
                      {`${record.row_count} movimientos · ${accountsById.get(record.account_id)?.name ?? 'Cuenta'} · ${formatShortDate(record.created_at.slice(0, 10))}`}
                    </Text>
                  </View>
                  {busy === `undo-${record.id}` ? (
                    <ActivityIndicator color={colors.textMuted} />
                  ) : (
                    <Text style={styles.undo}>Deshacer</Text>
                  )}
                </Pressable>
              ))}
            </Card>
          </View>
        )}
      </Screen>
    );
  }

  /* --------------------------- Paso 2: revisar ---------------------------- */
  const labels = columnLabels(loaded.rows, headerRow);
  const columnOptions = labels.map((label, index) => ({ value: String(index), label }));
  const setColumn = (key: keyof ColumnMapping) => (value: string) =>
    setMapping((current) => (current ? { ...current, [key]: Number(value) } : current));
  const splitMode = mapping.amount === null;
  const duplicateCount = parsed.filter((row) => duplicates.has(row.line)).length;

  return (
    <Screen edges={HEADER_EDGES}>
      <Card style={styles.fileCard}>
        <Ionicons name="document-text-outline" size={24} color={colors.primary} />
        <View style={styles.rowTexts}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {loaded.fileName}
          </Text>
          <Text style={styles.rowNote}>
            {parsed.length === 1 ? '1 movimiento' : `${parsed.length} movimientos`}
            {firstDate && lastDate ? ` · ${formatShortDate(firstDate)} a ${formatShortDate(lastDate)}` : ''}
          </Text>
        </View>
        <Pressable onPress={reset} hitSlop={12} accessibilityRole="button" accessibilityLabel="Elegir otro archivo">
          <Text style={styles.change}>Cambiar</Text>
        </Pressable>
      </Card>

      <ChipGroup
        label="¿De qué cuenta es este extracto?"
        options={activeAccounts.map((account) => ({
          value: account.id,
          label: account.name,
          icon: toIconName(account.icon, 'wallet'),
        }))}
        value={accountId}
        onChange={(id) => {
          setAccountId(id);
          setKeptDuplicates(new Set());
        }}
      />

      {showColumns ? (
        <View style={styles.section}>
          <Text style={styles.groupTitle}>Columnas del archivo</Text>
          <ChipGroup label="Fecha" options={columnOptions} value={String(mapping.date)} onChange={setColumn('date')} />
          <ChipGroup
            label="Descripción"
            options={columnOptions}
            value={String(mapping.description)}
            onChange={setColumn('description')}
          />
          <SegmentedControl
            segments={VALUE_MODES}
            value={splitMode ? 'split' : 'single'}
            onChange={(mode) =>
              setMapping((current) =>
                current
                  ? mode === 'single'
                    ? { ...current, amount: current.debit ?? Math.min(2, labels.length - 1), debit: null, credit: null }
                    : {
                        ...current,
                        amount: null,
                        debit: current.amount ?? Math.min(2, labels.length - 1),
                        credit: Math.min(3, labels.length - 1),
                      }
                  : current
              )
            }
            accessibilityLabel="Cómo vienen los valores"
          />
          {splitMode ? (
            <>
              <ChipGroup label="Débitos (salidas)" options={columnOptions} value={String(mapping.debit)} onChange={setColumn('debit')} />
              <ChipGroup label="Créditos (entradas)" options={columnOptions} value={String(mapping.credit)} onChange={setColumn('credit')} />
            </>
          ) : (
            <ChipGroup label="Valor" options={columnOptions} value={String(mapping.amount)} onChange={setColumn('amount')} />
          )}
        </View>
      ) : (
        <Button title="Ajustar columnas" variant="ghost" onPress={() => setShowColumns(true)} />
      )}

      {!splitMode && (
        <SegmentedControl
          segments={SIGN_MODES}
          value={invert ? 'invert' : 'normal'}
          onChange={(mode) => setInvert(mode === 'invert')}
          accessibilityLabel="Cómo vienen los gastos"
        />
      )}

      {parsed.length === 0 ? (
        <Notice message="Con estas columnas no salen movimientos. Revisa cuál columna es la fecha y cuál el valor." />
      ) : (
        <>
          <Card style={styles.summary}>
            <View style={styles.figures}>
              <View style={styles.figure}>
                <Text style={styles.figureLabel}>Gastos</Text>
                <Text style={[styles.figureValue, { color: colors.danger }]} numberOfLines={1} adjustsFontSizeToFit>
                  {formatMoney(expenseTotal)}
                </Text>
              </View>
              <View style={styles.figure}>
                <Text style={styles.figureLabel}>Ingresos</Text>
                <Text style={[styles.figureValue, { color: colors.success }]} numberOfLines={1} adjustsFontSizeToFit>
                  {formatMoney(incomeTotal)}
                </Text>
              </View>
            </View>
            <Text style={styles.rowNote}>
              {`Vas a importar ${selected.length} de ${parsed.length}.`}
              {duplicateCount > 0
                ? duplicateCount === 1
                  ? ' 1 ya estaba registrado y quedó sin marcar.'
                  : ` ${duplicateCount} ya estaban registrados y quedaron sin marcar.`
                : ''}
              {skipped === 1 ? ' Se omitió 1 fila sin fecha o valor (títulos, saldos).' : ''}
              {skipped > 1 ? ` Se omitieron ${skipped} filas sin fecha o valor (títulos, saldos).` : ''}
            </Text>
          </Card>

          {unclear.length > 0 && (
            <Button
              title={
                unclear.length === 1
                  ? '✨ Clasificar con IA 1 movimiento en "Otros"'
                  : `✨ Clasificar con IA ${unclear.length} movimientos en "Otros"`
              }
              variant="secondary"
              onPress={improveWithAI}
              loading={busy === 'ai'}
              disabled={!!busy}
            />
          )}
          {!!aiNotice && <Notice tone={aiNotice.tone} message={aiNotice.message} />}

          <Text style={styles.hint}>Toca un movimiento para incluirlo o quitarlo. Las categorías las puedes cambiar después en Movimientos.</Text>

          <Card flush>
            {parsed.slice(0, PREVIEW_ROWS).map((row, index) => {
              const checked = isSelected(row.line);
              const categoryId = categoryFor(row);
              const category = categoryId ? categoriesById.get(categoryId) : undefined;
              const isDuplicate = duplicates.has(row.line);
              return (
                <Pressable
                  key={row.line}
                  onPress={() => toggleRow(row.line)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={`${row.description}, ${formatMoney(row.amount)}`}
                  style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}>
                  <Ionicons
                    name={checked ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={checked ? colors.primary : colors.textSubtle}
                  />
                  <View style={styles.rowTexts}>
                    <Text style={[styles.rowTitle, !checked && styles.muted]} numberOfLines={1}>
                      {row.description || 'Sin descripción'}
                    </Text>
                    <Text style={styles.rowNote} numberOfLines={1}>
                      {formatShortDate(row.occurred_on)}
                      {category ? ` · ${category.name}` : ''}
                      {isDuplicate ? ' · Ya registrado' : ''}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.amount,
                      { color: row.type === 'expense' ? colors.danger : colors.success },
                      !checked && styles.muted,
                    ]}>
                    {row.type === 'expense' ? '-' : '+'}
                    {formatMoney(row.amount)}
                  </Text>
                </Pressable>
              );
            })}
          </Card>
          {parsed.length > PREVIEW_ROWS && (
            <Text style={styles.hint}>{`Y ${parsed.length - PREVIEW_ROWS} movimientos más que también se importan.`}</Text>
          )}
        </>
      )}

      {!!error && <Notice message={error} />}

      <Button
        title={selected.length === 1 ? 'Importar 1 movimiento' : `Importar ${selected.length} movimientos`}
        onPress={handleImport}
        loading={busy === 'import'}
        disabled={!selected.length || !!busy}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  introTitle: {
    color: colors.text,
    fontSize: fontSize.subtitle,
    fontWeight: '700',
    textAlign: 'center',
  },
  introText: {
    color: colors.textMuted,
    fontSize: fontSize.caption + 1,
    lineHeight: 20,
    textAlign: 'center',
  },
  paste: {
    minHeight: 110,
    textAlignVertical: 'top',
  },
  section: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '700',
    marginLeft: spacing.xs,
  },
  groupTitle: {
    color: colors.text,
    fontSize: fontSize.body,
    fontWeight: '700',
  },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  summary: {
    gap: spacing.sm,
  },
  figures: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  figure: {
    flex: 1,
    gap: 2,
  },
  figureLabel: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
  },
  figureValue: {
    fontSize: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  hint: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
    lineHeight: 18,
    marginHorizontal: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  rowTexts: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitle: {
    color: colors.text,
    fontSize: fontSize.caption + 1,
    fontWeight: '600',
  },
  rowNote: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    lineHeight: 18,
  },
  muted: {
    color: colors.textSubtle,
  },
  amount: {
    fontSize: fontSize.caption + 1,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  change: {
    color: colors.primary,
    fontSize: fontSize.caption + 1,
    fontWeight: '700',
  },
  undo: {
    color: colors.danger,
    fontSize: fontSize.caption,
    fontWeight: '700',
  },
});
