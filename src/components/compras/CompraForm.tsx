import { useEffect, useRef, useState } from 'react';
import { Alert, Dimensions, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ScrollViewInstance, TextInputInstance } from 'react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useSQLiteContext } from 'expo-sqlite';

import { formatMinorAsInput, formatMoneyInput, normalizeMoneyInput, parseMoneyToMinor, validateCompra } from '../../lib/validation';
import type { CompraMSI, NuevaCompraMSI } from '../../features/compras/types';
import { colors, radius, spacing } from '../../constants/theme';
import { formatDateLong, formatMonthLong, getLocalDateISO, parseDateISOToLocalDate } from '../../lib/dates';
import { calculateActiveMonthlyCommitment, calculateCompletionDate, calculateInstallmentAmounts } from '../../features/compras/calculations';
import { formatMoney } from '../../lib/money';
import { useComprasMSI } from '../../features/compras/hooks';
import {
  archiveCategoryName,
  archiveFinancialAccountName,
  archiveMerchantName,
  listCategoryNames,
  listFinancialAccountNames,
  listMerchantNames,
} from '../../database/repositories/comprasRepository';

type CompraFormProps = {
  initialValue?: CompraMSI;
  submitLabel: string;
  onSubmit: (value: NuevaCompraMSI) => Promise<void>;
  scrollable?: boolean;
  onFieldFocus?: (input: TextInputInstance) => void;
};

const today = getLocalDateISO();

export function CompraForm({ initialValue, submitLabel, onSubmit, scrollable = true, onFieldFocus }: CompraFormProps) {
  const database = useSQLiteContext();
  const { compras } = useComprasMSI();
  const [nombreProducto, setNombreProducto] = useState(initialValue?.nombreProducto ?? '');
  const [monto, setMonto] = useState(
    initialValue ? formatMinorAsInput(initialValue.montoTotalCentavos) : ''
  );
  const [meses, setMeses] = useState(initialValue?.mesesAPagar.toString() ?? '');
  const [fechaCompra, setFechaCompra] = useState(initialValue?.fechaCompra ?? today);
  const [fechaPrimerCargo, setFechaPrimerCargo] = useState(initialValue?.fechaPrimerCargo ?? today);
  const [tarjetaNombre, setTarjetaNombre] = useState(initialValue?.tarjetaNombre ?? '');
  const [comercioNombre, setComercioNombre] = useState(initialValue?.comercioNombre ?? '');
  const [categoriaNombre, setCategoriaNombre] = useState(initialValue?.categoriaNombre ?? '');
  const [suggestions, setSuggestions] = useState({ accounts: [] as string[], categories: [] as string[], merchants: [] as string[] });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollOffset = useRef(0);
  const keyboardHeight = useRef(0);

  useEffect(() => {
    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', (event) => {
        keyboardHeight.current = event.endCoordinates.height;
      }),
      Keyboard.addListener('keyboardDidHide', () => {
        keyboardHeight.current = 0;
      }),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  useEffect(() => {
    let isCurrent = true;
    void Promise.all([
      listFinancialAccountNames(database),
      listCategoryNames(database),
      listMerchantNames(database),
    ]).then(([accounts, categories, merchants]) => {
      if (isCurrent) setSuggestions({ accounts, categories, merchants });
    }).catch(() => {
      if (isCurrent) setSuggestions({ accounts: [], categories: [], merchants: [] });
    });

    return () => {
      isCurrent = false;
    };
  }, [database]);

  function revealField(input: TextInputInstance) {
    if (!scrollable) return;
    requestAnimationFrame(() => {
      setTimeout(() => {
        input.measureInWindow((_x, y, _width, height) => {
          const visibleBottom = Dimensions.get('window').height - keyboardHeight.current - 32;
          const fieldBottom = y + height;
          const targetOffset = fieldBottom > visibleBottom
            ? scrollOffset.current + fieldBottom - visibleBottom
            : y < 96
              ? scrollOffset.current + y - 96
              : scrollOffset.current;
          if (targetOffset !== scrollOffset.current) {
            scrollRef.current?.scrollTo({ y: Math.max(0, targetOffset), animated: true });
          }
        });
      }, 180);
    });
  }

  async function handleSubmit() {
    const value: NuevaCompraMSI = {
      nombreProducto,
      montoTotalCentavos: parseMoneyToMinor(monto),
      mesesAPagar: Number.parseInt(meses, 10),
      fechaCompra,
      fechaPrimerCargo,
      tarjetaNombre: tarjetaNombre.trim() || undefined,
      comercioNombre: comercioNombre.trim() || undefined,
      categoriaNombre: categoriaNombre.trim() || undefined,
    };
    const validationErrors = validateCompra(value);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setIsSaving(true);
    setSaveError(null);
    try {
      await onSubmit(value);
    } catch {
      setSaveError('No se pudo guardar la compra. Intenta nuevamente.');
    } finally {
      setIsSaving(false);
    }
  }

  const formContent = (
    <>
      <Field label="Producto" value={nombreProducto} onChangeText={setNombreProducto} onFocus={onFieldFocus ?? revealField} error={errors.nombreProducto} />
      <Field label="Monto total" helper="En pesos mexicanos" value={formatMoneyInput(monto)} onChangeText={(value) => setMonto(normalizeMoneyInput(value))} keyboardType="decimal-pad" onFocus={onFieldFocus ?? revealField} error={errors.montoTotalCentavos} />
      <Field label="Número de meses" value={meses} onChangeText={setMeses} keyboardType="number-pad" onFocus={onFieldFocus ?? revealField} error={errors.mesesAPagar} />
      <InstallmentPreview monto={monto} meses={meses} />
      <DateField label="Fecha de compra" value={fechaCompra} onChange={setFechaCompra} error={errors.fechaCompra} />
      <DateField label="Fecha del primer cargo" value={fechaPrimerCargo} onChange={setFechaPrimerCargo} error={errors.fechaPrimerCargo} />
      <LastPaymentPreview fechaPrimerCargo={fechaPrimerCargo} meses={meses} />
      <AutocompleteField
        label="Tarjeta"
        optional
        value={tarjetaNombre}
        onChangeText={setTarjetaNombre}
        suggestions={suggestions.accounts}
        onDelete={async (name) => {
          await archiveFinancialAccountName(database, name);
          setSuggestions((current) => ({ ...current, accounts: current.accounts.filter((item) => item !== name) }));
        }}
        onFocus={onFieldFocus ?? revealField}
      />
      <AutocompleteField
        label="Comercio"
        optional
        value={comercioNombre}
        onChangeText={setComercioNombre}
        suggestions={suggestions.merchants}
        onDelete={async (name) => {
          await archiveMerchantName(database, name);
          setSuggestions((current) => ({ ...current, merchants: current.merchants.filter((item) => item !== name) }));
        }}
        onFocus={onFieldFocus ?? revealField}
      />
      <AutocompleteField
        label="Categoría"
        optional
        value={categoriaNombre}
        onChangeText={setCategoriaNombre}
        suggestions={suggestions.categories}
        onDelete={async (name) => {
          await archiveCategoryName(database, name);
          setSuggestions((current) => ({ ...current, categories: current.categories.filter((item) => item !== name) }));
        }}
        onFocus={onFieldFocus ?? revealField}
      />
      {saveError ? <Text style={styles.error}>{saveError}</Text> : null}
      <MonthlyCommitmentPreview compras={compras} monto={monto} meses={meses} />
      <Pressable style={[styles.button, isSaving && styles.disabled]} disabled={isSaving} onPress={() => void handleSubmit()}>
        <Text style={styles.buttonText}>{isSaving ? 'Guardando...' : submitLabel}</Text>
      </Pressable>
    </>
  );

  if (scrollable) {
    return (
      <KeyboardAvoidingView style={styles.keyboardContainer} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" onScroll={(event) => { scrollOffset.current = event.nativeEvent.contentOffset.y; }} scrollEventThrottle={16}>
          {formContent}
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return <View style={[styles.content, styles.inlineContent]}>{formContent}</View>;
}

type FieldProps = {
  label: string;
  helper?: string;
  optional?: boolean;
  onFocus?: (input: TextInputInstance) => void;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: 'default' | 'decimal-pad' | 'number-pad';
  error?: string;
};

type DateFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
};

type AutocompleteFieldProps = {
  label: string;
  optional?: boolean;
  value: string;
  onChangeText: (value: string) => void;
  suggestions: string[];
  onDelete?: (name: string) => Promise<void>;
  onFocus?: (input: TextInputInstance) => void;
};

function AutocompleteField({ label, optional, value, onChangeText, suggestions, onDelete, onFocus }: AutocompleteFieldProps) {
  const inputRef = useRef<TextInputInstance>(null);
  const [isFocused, setIsFocused] = useState(false);
  const query = value.trim().toLocaleLowerCase();
  const matches = query
    ? suggestions
        .filter((suggestion) => suggestion.toLocaleLowerCase().includes(query))
        .slice(0, 6)
    : [];

  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {optional ? <Text style={styles.optional}>Opcional</Text> : null}
      </View>
      <TextInput
        style={styles.input}
        value={value}
        ref={inputRef}
        onChangeText={onChangeText}
        placeholderTextColor={colors.subtle}
        onFocus={() => {
          setIsFocused(true);
          if (inputRef.current) onFocus?.(inputRef.current);
        }}
        onBlur={() => setTimeout(() => setIsFocused(false), 150)}
        autoCapitalize="sentences"
      />
      {isFocused && matches.length > 0 ? (
        <View style={styles.suggestions}>
          {matches.map((suggestion, index) => (
            <Pressable
              key={suggestion}
              style={[styles.suggestion, index < matches.length - 1 ? styles.suggestionDivider : null]}
              accessibilityRole="button"
              onPress={() => {
                onChangeText(suggestion);
                setIsFocused(false);
                inputRef.current?.blur();
              }}
              onLongPress={() => {
                Alert.alert(
                  'Borrar sugerencia',
                  `¿Eliminar «${suggestion}» de las sugerencias?`,
                  [
                    { text: 'Cancelar', style: 'cancel' },
                    {
                      text: 'Borrar',
                      style: 'destructive',
                      onPress: () => {
                        void onDelete?.(suggestion).catch(() => {
                          Alert.alert('Error', 'No se pudo borrar la sugerencia.');
                        });
                      },
                    },
                  ]
                );
              }}
            >
              <Text style={styles.suggestionText}>{suggestion}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function InstallmentPreview({ monto, meses }: { monto: string; meses: string }) {
  const count = Number.parseInt(meses, 10);
  const totalMinor = parseMoneyToMinor(monto);
  if (!Number.isInteger(totalMinor) || totalMinor <= 0 || !Number.isInteger(count) || count <= 0) return null;

  const amounts = calculateInstallmentAmounts(totalMinor, count);
  const groupedAmounts = Array.from(new Map(amounts.map((amount) => [amount, amounts.filter((item) => item === amount).length])).entries());

  return (
    <View style={styles.preview}>
      <Text style={styles.previewLabel}>DESGLOSE DE MENSUALIDADES</Text>
      {groupedAmounts.map(([amountMinor, quantity]) => (
        <Text key={amountMinor} style={styles.previewValue}>
          {formatMoney(amountMinor)} × {quantity} {quantity === 1 ? 'mensualidad' : 'mensualidades'}
        </Text>
      ))}
    </View>
  );
}

function LastPaymentPreview({ fechaPrimerCargo, meses }: { fechaPrimerCargo: string; meses: string }) {
  const count = Number.parseInt(meses, 10);
  if (!Number.isInteger(count) || count <= 0) return null;

  try {
    const completionDate = calculateCompletionDate(fechaPrimerCargo, count);
    return (
      <View style={styles.preview}>
        <Text style={styles.previewLabel}>ÚLTIMO PAGO ESTIMADO</Text>
        <Text style={styles.previewValue}>{formatMonthLong(completionDate.slice(0, 7))}</Text>
      </View>
    );
  } catch {
    return null;
  }
}

function MonthlyCommitmentPreview({ compras, monto, meses }: { compras: CompraMSI[]; monto: string; meses: string }) {
  const count = Number.parseInt(meses, 10);
  const totalMinor = parseMoneyToMinor(monto);
  if (!Number.isInteger(totalMinor) || totalMinor <= 0 || !Number.isInteger(count) || count <= 0) return null;

  const currentCommitment = calculateActiveMonthlyCommitment(compras);
  const newCommitment = Math.floor(totalMinor / count);
  const totalCommitment = currentCommitment + newCommitment;

  return (
    <View style={styles.preview}>
      <Text style={styles.previewLabel}>COMPROMISO MENSUAL PROYECTADO</Text>
      <View style={styles.commitmentRow}><Text style={styles.previewValue}>Compromiso actual</Text><Text style={styles.previewValue}>{formatMoney(currentCommitment)}</Text></View>
      <View style={styles.commitmentRow}><Text style={styles.previewValue}>Nueva compra</Text><Text style={styles.previewValue}>+ {formatMoney(newCommitment)}</Text></View>
      <View style={[styles.commitmentRow, styles.commitmentTotal]}><Text style={styles.commitmentTotalText}>Total mensual</Text><Text style={styles.commitmentTotalText}>{formatMoney(totalCommitment)}</Text></View>
    </View>
  );
}

function DateField({ label, value, onChange, error }: DateFieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        style={[styles.input, styles.dateInput, error ? styles.inputError : null]}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatDateLong(value)}`}
        onPress={() => DateTimePickerAndroid.open({
          value: parseDateISOToLocalDate(value),
          mode: 'date',
          display: 'calendar',
          onValueChange: (_event, selectedDate) => {
            onChange(getLocalDateISO(selectedDate));
          },
        })}
      >
        <Text style={styles.dateValue}>{formatDateLong(value)}</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function Field({ label, helper, optional, value, onChangeText, keyboardType = 'default', onFocus, error }: FieldProps) {
  const inputRef = useRef<TextInputInstance>(null);

  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {optional ? <Text style={styles.optional}>Opcional</Text> : null}
      </View>
      {helper ? <Text style={styles.helper}>{helper}</Text> : null}
      <TextInput
        style={[styles.input, error ? styles.inputError : null]}
        value={value}
        ref={inputRef}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        placeholderTextColor={colors.subtle}
        onFocus={() => { if (inputRef.current) onFocus?.(inputRef.current); }}
        autoCapitalize="sentences"
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  keyboardContainer: { flex: 1 },
  content: { gap: spacing.md, padding: spacing.lg, paddingBottom: 320 },
  inlineContent: { paddingBottom: 0 },
  field: { gap: spacing.xs },
  labelRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  label: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  optional: { color: colors.subtle, fontSize: 12, fontWeight: '700' },
  helper: { color: colors.muted, fontSize: 12 },
  input: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.sm, borderWidth: 1, color: colors.ink, minHeight: 50, paddingHorizontal: 14, fontSize: 16 },
  dateInput: { justifyContent: 'center' },
  dateValue: { color: colors.ink, fontSize: 16 },
  preview: { backgroundColor: colors.primarySoft, borderRadius: radius.sm, gap: 4, padding: spacing.md },
  previewLabel: { color: colors.primary, fontSize: 11, fontWeight: '900' },
  previewValue: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  commitmentRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  commitmentTotal: { borderTopColor: colors.primarySoft, borderTopWidth: 1, paddingTop: spacing.sm },
  commitmentTotalText: { color: colors.ink, fontSize: 17, fontWeight: '900' },
  suggestions: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.sm, borderWidth: 1, overflow: 'hidden' },
  suggestion: { justifyContent: 'center', minHeight: 44, paddingHorizontal: 14 },
  suggestionDivider: { borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  suggestionText: { color: colors.ink, fontSize: 15 },
  inputError: { borderColor: colors.danger },
  error: { color: colors.danger, fontSize: 13 },
  button: { alignItems: 'center', backgroundColor: colors.primary, borderRadius: radius.md, minHeight: 54, justifyContent: 'center', marginTop: spacing.sm },
  disabled: { opacity: 0.6 },
  buttonText: { color: colors.surface, fontSize: 16, fontWeight: '900' },
});
