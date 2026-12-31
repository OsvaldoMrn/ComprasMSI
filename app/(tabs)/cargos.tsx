import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { calculateInstallments, calculateMonthlyProjection, calculateUpcomingCharges } from '../../src/features/compras/calculations';
import { useComprasMSI } from '../../src/features/compras/hooks';
import { formatMoney } from '../../src/lib/money';
import { formatMonthLong, getLocalDateISO } from '../../src/lib/dates';
import { colors, radius, spacing } from '../../src/constants/theme';

export default function CargosScreen() {
  const { compras, isLoading } = useComprasMSI();
  const insets = useSafeAreaInsets();
  const today = getLocalDateISO();
  const upcomingCharges = calculateUpcomingCharges(compras, today);
  const projections = calculateMonthlyProjection(compras, today);
  const currentMonth = formatMonthLong(today.slice(0, 7));
  const [expandedMonth, setExpandedMonth] = useState<string | null>(projections[0]?.month ?? null);

  return (
    <ScrollView style={styles.scrollView} contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + 48 }]}>
      <Text style={styles.kicker}>VISTA GENERAL</Text>
      <Text style={styles.title}>Cargos MSI</Text>
      <Text style={styles.subtitle}>Cargos proyectados para {currentMonth}.</Text>
      {isLoading ? <Text style={styles.muted}>Cargando...</Text> : upcomingCharges.length === 0 ? (
        <View style={styles.empty}><Text style={styles.emptyTitle}>Todo despejado</Text><Text style={styles.muted}>No hay cargos proyectados para este mes.</Text></View>
      ) : upcomingCharges.map((charge) => (
        <Link key={`${charge.compraId}-${charge.number}`} href={{ pathname: '/compras/[id]', params: { id: charge.compraId.toString() } }} asChild>
          <Pressable style={styles.charge}>
            <View style={styles.chargeCopy}>
              <Text style={styles.chargeTitle}>{charge.nombreProducto}</Text>
              <Text style={styles.chargeMeta}>Cargo {charge.number}/{charge.totalInstallments}  ·  {formatMonthLong(charge.dueDate.slice(0, 7))}</Text>
              <Text style={[styles.statusBadge, chargeStatusStyle(charge.dueDate, today)]}>{chargeStatusLabel(charge.dueDate, today)}</Text>
            </View>
            <Text style={styles.chargeAmount}>{formatMoney(charge.amountMinor)}</Text>
          </Pressable>
        </Link>
      ))}
      <Text style={styles.sectionTitle}>Proyección de compromisos</Text>
      <View style={styles.projectionList}>
        {projections.map((projection, projectionIndex) => {
          const expanded = expandedMonth === projection.month;
          const isDebtFreeMonth = projectionIndex === projections.length - 1;
          const monthCharges = compras
            .filter((compra) => compra.estado === 'active')
            .flatMap((compra) => calculateInstallments(compra, getLocalDateISO()).map((installment) => ({ ...installment, nombreProducto: compra.nombreProducto, compraId: compra.id, totalInstallments: compra.mesesAPagar })))
            .filter((charge) => charge.dueDate.startsWith(projection.month) && !charge.coveredByDate && !charge.paidManually);
          return (
            <View key={projection.month} style={styles.projectionBlock}>
              <Pressable style={styles.projectionRow} onPress={() => setExpandedMonth(expanded ? null : projection.month)}>
                <View><Text style={styles.month}>{formatMonth(projection.month)}</Text><Text style={isDebtFreeMonth ? styles.debtFreeLabel : styles.muted}>{isDebtFreeMonth ? 'Último mes' : `${projection.chargeCount} cargo(s)`}</Text></View>
                <View style={styles.projectionRight}><Text style={styles.projectionAmount}>{formatMoney(projection.totalMinor)}</Text><Text style={styles.chevron}>{expanded ? '−' : '+'}</Text></View>
              </Pressable>
              {expanded ? <View style={styles.breakdown}>
                {monthCharges.length === 0 ? <Text style={styles.muted}>Sin cargos proyectados.</Text> : monthCharges.map((charge) => (
                  <Link key={`${charge.compraId}-${charge.number}`} href={{ pathname: '/compras/[id]', params: { id: charge.compraId.toString() } }} asChild>
                    <Pressable style={styles.breakdownItem}>
                      <View style={styles.breakdownHeader}>
                        <Text style={styles.breakdownTitle} numberOfLines={1}>{charge.nombreProducto}</Text>
                        <Text style={styles.breakdownAmount}>{formatMoney(charge.amountMinor)}</Text>
                      </View>
                      <Text style={[styles.statusBadge, styles.breakdownStatus, chargeStatusStyle(charge.dueDate, today)]}>{chargeStatusLabel(charge.dueDate, today)}</Text>
                      <Text style={styles.breakdownMeta}>Cargo {charge.number} de {charge.totalInstallments}</Text>
                    </Pressable>
                  </Link>
                ))}
              </View> : null}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

function chargeStatusLabel(dueDate: string, today: string): 'Vencido' | 'Hoy' | 'Próximo' {
  if (dueDate < today) return 'Vencido';
  if (dueDate === today) return 'Hoy';
  return 'Próximo';
}

function chargeStatusStyle(dueDate: string, today: string) {
  const status = chargeStatusLabel(dueDate, today);
  if (status === 'Vencido') return styles.statusElapsed;
  if (status === 'Hoy') return styles.statusToday;
  return styles.statusUpcoming;
}

function formatMonth(month: string): string {
  const [year, monthNumber] = month.split('-');
  const names = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  return `${names[Number(monthNumber) - 1]} ${year}`;
}

const styles = StyleSheet.create({
  scrollView: { backgroundColor: colors.canvas, flex: 1 },
  content: { gap: spacing.md, padding: spacing.lg, paddingBottom: 48, paddingTop: spacing.xl },
  kicker: { color: colors.muted, fontSize: 12, fontWeight: '800' },
  title: { color: colors.ink, fontSize: 30, fontWeight: '900' },
  subtitle: { color: colors.muted, fontSize: 15, marginTop: -spacing.sm },
  charge: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.md, borderWidth: 1, flexDirection: 'row', justifyContent: 'space-between', padding: spacing.md },
  chargeCopy: { flex: 1, gap: 4 },
  chargeTitle: { color: colors.ink, fontSize: 16, fontWeight: '900' },
  chargeMeta: { color: colors.muted, fontSize: 13 },
  chargeAmount: { color: colors.primary, fontSize: 16, fontWeight: '900', marginLeft: spacing.sm },
  statusBadge: { alignSelf: 'flex-start', borderRadius: radius.pill, fontSize: 11, fontWeight: '900', marginTop: 2, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 4 },
  statusElapsed: { backgroundColor: colors.dangerSoft, color: colors.danger },
  statusToday: { backgroundColor: colors.primarySoft, color: colors.primary },
  statusUpcoming: { backgroundColor: colors.line, color: colors.muted },
  breakdownStatus: { marginBottom: 2, marginTop: 3 },
  sectionTitle: { color: colors.ink, fontSize: 21, fontWeight: '900', marginTop: spacing.md },
  projectionList: { gap: spacing.sm, marginTop: spacing.xs },
  projectionBlock: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.md, borderWidth: 1, overflow: 'hidden' },
  projectionRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', padding: spacing.md },
  month: { color: colors.ink, fontSize: 16, fontWeight: '900' },
  debtFreeLabel: { color: colors.success, fontSize: 13, fontWeight: '800' },
  projectionRight: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  projectionAmount: { color: colors.primary, fontSize: 16, fontWeight: '900' },
  chevron: { color: colors.primary, fontSize: 22, fontWeight: '800', width: 20 },
  breakdown: { backgroundColor: colors.canvas, borderTopColor: colors.line, borderTopWidth: 1, gap: spacing.md, padding: spacing.md },
  breakdownItem: { gap: 3 },
  breakdownHeader: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm, justifyContent: 'space-between' },
  breakdownTitle: { color: colors.ink, flex: 1, fontSize: 14, fontWeight: '800' },
  breakdownAmount: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  breakdownMeta: { color: colors.muted, fontSize: 12, fontStyle: 'italic' },
  empty: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.md, borderWidth: 1, gap: spacing.xs, padding: spacing.lg },
  emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: '900' },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
