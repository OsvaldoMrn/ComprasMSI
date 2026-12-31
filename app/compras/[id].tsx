import { Feather } from '@expo/vector-icons';
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getCompraById } from '../../src/database/repositories/comprasRepository';
import { calculateFinancialSummary } from '../../src/features/compras/calculations';
import { useComprasMSI } from '../../src/features/compras/hooks';
import { useSQLiteContext } from 'expo-sqlite';
import type { CompraMSI } from '../../src/features/compras/types';
import { colors, radius, spacing } from '../../src/constants/theme';
import { formatDateLong, formatDateReadable } from '../../src/lib/dates';
import { formatMoney } from '../../src/lib/money';

export default function CompraDetalleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const database = useSQLiteContext();
  const { remove } = useComprasMSI();
  const [compra, setCompra] = useState<CompraMSI | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const purchase = await getCompraById(database, Number(id));
      setCompra(purchase);
      setIsLoading(false);
    }
    void load();
  }, [database, id]);

  if (isLoading) return <ActivityIndicator style={styles.loader} />;
  if (!compra) return <Redirect href="/" />;
  const currentCompra = compra;
  const summary = calculateFinancialSummary(currentCompra);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Stack.Screen options={{
        title: currentCompra.nombreProducto,
        headerRight: () => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Editar compra"
            hitSlop={10}
            onPress={() => router.push({ pathname: '/compras/[id]/editar', params: { id: currentCompra.id.toString() } })}
          >
            <Feather name="edit-2" size={20} color={colors.ink} />
          </Pressable>
        ),
      }} />
      <Text style={styles.kicker}>DETALLE DE COMPRA</Text>
      <Text style={styles.title}>{currentCompra.nombreProducto}</Text>
      <View style={styles.summary}>
        <Metric label="Fecha de compra" value={formatDateLong(currentCompra.fechaCompra)} />
        <Metric label="Mensualidad" value={formatMoney(summary.monthlyAmountMinor)} />
        <Metric label="Cargos con fecha cumplida" value={`${summary.elapsedInstallments} de ${currentCompra.mesesAPagar}`} />
        <Metric label="Deuda MSI proyectada" value={formatMoney(summary.remainingDebtMinor)} />
        <Metric label="Termina" value={formatDateLong(summary.completionDate)} />
      </View>
      <Text style={styles.sectionTitle}>Calendario de cargos MSI</Text>
      <Text style={styles.disclaimer}>Las fechas y montos son compromisos proyectados; no representan pagos bancarios confirmados.</Text>
      <View style={styles.schedule}>
        {summary.installments.map((installment) => (
          <View key={installment.number} style={styles.installment}>
            <View>
                <Text style={styles.installmentTitle}>Cargo {installment.number}</Text>
                <Text style={styles.installmentDate}>{formatDateReadable(installment.dueDate)}</Text>
            </View>
            <View style={styles.installmentRight}>
              <Text style={styles.installmentAmount}>{formatMoney(installment.amountMinor)}</Text>
              <Text style={styles.status}>{statusLabel(installment.status)}</Text>
            </View>
          </View>
        ))}
      </View>
      <Pressable
        style={styles.deleteButton}
        onPress={() => Alert.alert('Eliminar compra', 'Esta compra y sus mensualidades se borrarán permanentemente. Esta acción no se puede deshacer.', [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Eliminar', style: 'destructive', onPress: () => void deleteAndGo() },
        ])}
      >
        <Text style={styles.deleteText}>Eliminar compra</Text>
      </Pressable>
    </ScrollView>
  );

  async function deleteAndGo() {
    try {
      await remove(currentCompra.id);
      router.replace('/compras');
    } catch {
      Alert.alert('No se pudo eliminar', 'Intenta nuevamente.');
    }
  }
}

function statusLabel(status: 'upcoming' | 'current' | 'elapsed'): string {
  if (status === 'elapsed') return 'Cargo con fecha cumplida';
  if (status === 'current') return 'Cargo de hoy';
  return 'Cargo próximo';
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: colors.canvas, flex: 1 },
  content: { paddingBottom: spacing.xl },
  kicker: { color: colors.muted, fontSize: 11, fontWeight: '800', paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  title: { color: colors.ink, fontSize: 30, fontWeight: '900', paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
  summary: { backgroundColor: colors.primary, borderRadius: radius.lg, gap: spacing.md, margin: spacing.lg, padding: spacing.lg },
  metric: { gap: 2 },
  metricLabel: { color: '#C9D6FF', fontSize: 12, fontWeight: '800' },
  metricValue: { color: colors.ink, fontSize: 20, fontWeight: '900' },
  sectionTitle: { color: colors.ink, fontSize: 20, fontWeight: '900', paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  disclaimer: { color: colors.muted, fontSize: 13, lineHeight: 19, paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
  schedule: { gap: spacing.sm, padding: spacing.lg },
  installment: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.md, borderWidth: 1, flexDirection: 'row', justifyContent: 'space-between', padding: spacing.md },
  installmentTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  installmentDate: { color: colors.muted, fontSize: 13, marginTop: 3 },
  installmentRight: { alignItems: 'flex-end', gap: 3 },
  installmentAmount: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  status: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  loader: { flex: 1 },
  notFound: { color: colors.muted, padding: spacing.lg },
  deleteButton: { alignItems: 'center', borderColor: colors.danger, borderRadius: radius.sm, borderWidth: 1, margin: spacing.lg, minHeight: 48, justifyContent: 'center' },
  deleteText: { color: colors.danger, fontWeight: '800' },
});
