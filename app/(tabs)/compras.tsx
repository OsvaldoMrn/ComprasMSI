import { Link } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSQLiteContext } from 'expo-sqlite';

import { calculateFinancialSummary, calculateMonthlyAmount, isCompraFinished } from '../../src/features/compras/calculations';
import { useComprasMSI } from '../../src/features/compras/hooks';
import type { CompraMSI } from '../../src/features/compras/types';
import { colors, radius, spacing } from '../../src/constants/theme';
import { formatMonthLong } from '../../src/lib/dates';
import { formatMoney } from '../../src/lib/money';
import { listCategoryNames, listFinancialAccountNames } from '../../src/database/repositories/comprasRepository';

type StatusFilter = 'all' | 'active' | 'finished';
type SortOption = 'recent' | 'monthly' | 'debt' | 'completion';

export default function ComprasScreen() {
  const { compras, isLoading, error } = useComprasMSI();
  const database = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [cardFilter, setCardFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [sortOption, setSortOption] = useState<SortOption>('recent');
  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);
  const [cardOptions, setCardOptions] = useState<string[]>([]);
  const [openFilter, setOpenFilter] = useState<'category' | 'card' | null>(null);

  useEffect(() => {
    let isCurrent = true;
    void Promise.all([
      listCategoryNames(database),
      listFinancialAccountNames(database),
    ]).then(([categories, cards]) => {
      if (isCurrent) {
        setCategoryOptions(categories);
        setCardOptions(cards);
      }
    }).catch(() => {
      if (isCurrent) {
        setCategoryOptions([]);
        setCardOptions([]);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [database]);

  const visibleCompras = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    const normalizedCategory = categoryFilter.trim().toLocaleLowerCase();
    const normalizedCard = cardFilter.trim().toLocaleLowerCase();
    return compras.filter((compra) => {
      const matchesSearch = !normalizedSearch || [compra.nombreProducto, compra.comercioNombre, compra.categoriaNombre, compra.tarjetaNombre].filter(Boolean).some((value) => value!.toLocaleLowerCase().includes(normalizedSearch));
      const matchesCategory = !normalizedCategory || compra.categoriaNombre?.toLocaleLowerCase() === normalizedCategory;
      const matchesCard = !normalizedCard || compra.tarjetaNombre?.toLocaleLowerCase() === normalizedCard;
      const finished = compra.estado === 'active' && isCompraFinished(compra);
      const matchesStatus = statusFilter === 'all' || (statusFilter === 'finished' && finished) || (statusFilter === 'active' && compra.estado === 'active' && !finished);
      return matchesSearch && matchesCategory && matchesCard && matchesStatus;
    }).sort((first, second) => compareCompras(first, second, sortOption));
  }, [cardFilter, categoryFilter, compras, search, sortOption, statusFilter]);

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.lg }]}>
      <View style={styles.header}><View><Text style={styles.kicker}>REGISTRO</Text><Text style={styles.title}>Mis compras</Text></View></View>
      <TextInput style={styles.searchInput} value={search} onChangeText={setSearch} placeholder="Buscar una compra..." placeholderTextColor={colors.subtle} />
      <View style={styles.filterButtonRow}>
        <Pressable style={[styles.filterButton, categoryFilter ? styles.filterButtonSelected : null]} onPress={() => setOpenFilter('category')}>
          <Text style={[styles.filterButtonText, categoryFilter ? styles.filterButtonTextSelected : null]} numberOfLines={1}>{categoryFilter || 'Categoría'}</Text>
        </Pressable>
        <Pressable style={[styles.filterButton, cardFilter ? styles.filterButtonSelected : null]} onPress={() => setOpenFilter('card')}>
          <Text style={[styles.filterButtonText, cardFilter ? styles.filterButtonTextSelected : null]} numberOfLines={1}>{cardFilter || 'Tarjeta'}</Text>
        </Pressable>
      </View>
      <Text style={styles.controlLabel}>MOSTRAR</Text>
      <View style={styles.chipRow}>{(['active', 'finished', 'all'] as StatusFilter[]).map((option) => <Pressable key={option} style={[styles.chip, statusFilter === option && styles.chipSelected]} onPress={() => setStatusFilter(option)}><Text style={statusFilter === option ? styles.chipTextSelected : styles.chipText}>{statusLabel(option)}</Text></Pressable>)}</View>
      <Text style={styles.controlLabel}>ORDENAR POR</Text>
      <View style={styles.chipRow}>{(['recent', 'monthly', 'debt', 'completion'] as SortOption[]).map((option) => <Pressable key={option} style={[styles.chip, sortOption === option && styles.chipSelected]} onPress={() => setSortOption(option)}><Text style={sortOption === option ? styles.chipTextSelected : styles.chipText}>{sortLabel(option)}</Text></Pressable>)}</View>
      {isLoading ? <ActivityIndicator /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!isLoading && compras.length === 0 ? <Text style={styles.empty}>Todavía no tienes compras registradas.</Text> : null}
      {!isLoading && compras.length > 0 && visibleCompras.length === 0 ? <Text style={styles.empty}>No hay compras que coincidan con estos filtros.</Text> : null}
      <FlatList
        data={visibleCompras}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
        renderItem={({ item }) => {
          const summary = calculateFinancialSummary(item);
          return (
            <View style={styles.card}>
              <Link href={{ pathname: '/compras/[id]', params: { id: item.id.toString() } }} asChild>
                <Pressable>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle} numberOfLines={1}>{item.nombreProducto}</Text>
                    <Text style={styles.cardAmount}>{getPrimaryValue(item, sortOption)}</Text>
                  </View>
                  <View style={styles.progressRow}>
                    <Text style={styles.progressText}>{summary.coveredInstallments} de {item.mesesAPagar} pagados</Text>
                    <Text style={styles.remainingText}>Quedan {formatMoney(summary.remainingDebtMinor)}</Text>
                  </View>
                  <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${(summary.coveredInstallments / item.mesesAPagar) * 100}%` }]} />
                  </View>
                  <Text style={styles.cardMeta}>{formatMonthLong(item.fechaCompra.slice(0, 7))}</Text>
                  <View style={styles.tagRow}>
                    {item.tarjetaNombre ? <Text style={styles.tag}>{item.tarjetaNombre}</Text> : null}
                    {item.categoriaNombre ? <Text style={styles.tag}>{item.categoriaNombre}</Text> : null}
                    <Text style={[styles.tag, item.estado === 'archived' ? styles.tagArchived : isCompraFinished(item) ? styles.tagFinished : styles.tagActive]}>{item.estado === 'archived' ? 'Archivada' : isCompraFinished(item) ? 'Terminada' : 'Activa'}</Text>
                  </View>
                </Pressable>
              </Link>
            </View>
          );
        }}
      />
      <Modal visible={openFilter !== null} transparent animationType="fade" onRequestClose={() => setOpenFilter(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setOpenFilter(null)}>
          <Pressable style={[styles.modalSheet, { paddingBottom: insets.bottom + spacing.lg }]} onPress={() => null}>
            <Text style={styles.modalTitle}>{openFilter === 'category' ? 'Categoría' : 'Tarjeta'}</Text>
            <View style={styles.modalOptions}>
              {['', ...(openFilter === 'category' ? categoryOptions : cardOptions)].map((option) => {
                const selected = openFilter === 'category' ? categoryFilter === option : cardFilter === option;
                return (
                  <Pressable
                    key={option || 'all'}
                    style={[styles.modalOption, selected ? styles.modalOptionSelected : null]}
                    onPress={() => {
                      if (openFilter === 'category') setCategoryFilter(option);
                      if (openFilter === 'card') setCardFilter(option);
                      setOpenFilter(null);
                    }}
                  >
                    <Text style={[styles.modalOptionText, selected ? styles.modalOptionTextSelected : null]}>{option || 'Todas'}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function statusLabel(status: StatusFilter): string { return { all: 'Todas', active: 'Activas', finished: 'Terminadas' }[status]; }
function sortLabel(sort: SortOption): string { return { recent: 'Recientes', monthly: 'Mensualidad', debt: 'Deuda', completion: 'Término' }[sort]; }
function compareCompras(first: CompraMSI, second: CompraMSI, sort: SortOption): number { if (sort === 'monthly') return calculateMonthlyAmount(second) - calculateMonthlyAmount(first); if (sort === 'debt') return calculateFinancialSummary(second).remainingDebtMinor - calculateFinancialSummary(first).remainingDebtMinor; if (sort === 'completion') return calculateFinancialSummary(first).completionDate.localeCompare(calculateFinancialSummary(second).completionDate); return second.fechaCompra.localeCompare(first.fechaCompra) || second.id - first.id; }
function getPrimaryValue(compra: CompraMSI, sort: SortOption): string {
  if (sort === 'monthly') return `${formatMoney(calculateMonthlyAmount(compra))}`;
  if (sort === 'debt') return `${formatMoney(calculateFinancialSummary(compra).remainingDebtMinor)}`;
  if (sort === 'completion') return `${formatMonth(calculateFinancialSummary(compra).completionDate.slice(0, 7))}`;
  return `${formatMoney(compra.montoTotalCentavos)}`;
}
function formatMonth(month: string): string {
  const [year, monthNumber] = month.split('-');
  const names = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  return `${names[Number(monthNumber) - 1]} ${year}`;
}

const styles = StyleSheet.create({
  container: { backgroundColor: colors.canvas, flex: 1, padding: spacing.lg },
  header: { alignItems: 'center', flexDirection: 'row', marginBottom: spacing.md },
  kicker: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  title: { color: colors.ink, fontSize: 30, fontWeight: '900', marginTop: 2 },
  searchInput: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.sm, borderWidth: 1, color: colors.ink, fontSize: 15, minHeight: 48, paddingHorizontal: 14 },
  filterButtonRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  filterButton: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.pill, borderWidth: 1, flex: 1, minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  filterButtonSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  filterButtonText: { color: colors.muted, fontSize: 13, fontWeight: '800' },
  filterButtonTextSelected: { color: colors.primary },
  controlLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', marginBottom: 6, marginTop: spacing.md },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  chipTextSelected: { color: colors.surface, fontSize: 13, fontWeight: '800' },
  modalBackdrop: { backgroundColor: 'rgba(18, 24, 38, 0.42)', flex: 1, justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: colors.canvas, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  modalTitle: { color: colors.ink, fontSize: 20, fontWeight: '900' },
  modalOptions: { gap: 8 },
  modalOption: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.sm, borderWidth: 1, minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.md },
  modalOptionSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  modalOptionText: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  modalOptionTextSelected: { color: colors.surface },
  list: { gap: spacing.md, paddingBottom: 24, paddingTop: spacing.md },
  card: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.md, borderWidth: 1, padding: spacing.md },
  cardHeader: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm, justifyContent: 'space-between' },
  cardTitle: { color: colors.ink, flex: 1, fontSize: 19, fontWeight: '900' },
  cardAmount: { color: colors.primary, fontSize: 17, fontWeight: '900', marginLeft: spacing.sm },
  progressRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm },
  progressText: { color: colors.muted, fontSize: 12, fontWeight: '800' },
  remainingText: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  progressTrack: { backgroundColor: colors.line, borderRadius: radius.pill, height: 5, marginTop: 7, overflow: 'hidden' },
  progressFill: { backgroundColor: colors.success, borderRadius: radius.pill, height: 5, maxWidth: '100%' },
  cardMeta: { color: colors.muted, fontSize: 12, marginTop: 8 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 3 },
  tag: { backgroundColor: colors.canvas, borderRadius: radius.pill, color: colors.muted, fontSize: 12, fontWeight: '700', overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 5 },
  tagActive: { backgroundColor: colors.successSoft, color: colors.success },
  tagFinished: { backgroundColor: colors.primarySoft, color: colors.primary },
  tagArchived: { backgroundColor: colors.canvas, color: colors.muted },
  empty: { color: colors.muted, paddingVertical: 30, textAlign: 'center' },
  error: { color: colors.danger },
});
