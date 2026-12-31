import type { CompraMSI } from './types';

export type InstallmentStatus = 'upcoming' | 'current' | 'elapsed';

export type Installment = {
  number: number;
  dueDate: string;
  amountMinor: number;
  status: InstallmentStatus;
  paidManually: boolean;
  coveredByDate: boolean;
};

export type CompraFinancialSummary = {
  monthlyAmountMinor: number;
  elapsedInstallments: number;
  coveredInstallments: number;
  remainingInstallments: number;
  remainingDebtMinor: number;
  completionDate: string;
  installments: Installment[];
};

export type UpcomingCharge = Installment & {
  compraId: number;
  nombreProducto: string;
  totalInstallments: number;
};

export type MonthlyProjection = {
  month: string;
  totalMinor: number;
  chargeCount: number;
};

function parseDate(dateValue: string): Date {
  const date = new Date(`${dateValue}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Fecha inválida: ${dateValue}`);
  }
  return date;
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(dateValue: string, dayOffset: number): string {
  const date = parseDate(dateValue);
  date.setUTCDate(date.getUTCDate() + dayOffset);
  return formatDate(date);
}

function addMonths(dateValue: string, monthOffset: number): string {
  const source = parseDate(dateValue);
  const targetMonth = source.getUTCMonth() + monthOffset;
  const targetYear = source.getUTCFullYear() + Math.floor(targetMonth / 12);
  const normalizedMonth = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const day = Math.min(source.getUTCDate(), lastDay);
  return formatDate(new Date(Date.UTC(targetYear, normalizedMonth, day)));
}

export function calculateInstallmentAmounts(totalMinor: number, count: number): number[] {
  if (!Number.isInteger(totalMinor) || totalMinor <= 0) {
    throw new Error('El monto total debe ser un entero positivo en centavos.');
  }
  if (!Number.isInteger(count) || count <= 0) {
    throw new Error('El número de mensualidades debe ser un entero positivo.');
  }
  const base = Math.floor(totalMinor / count);
  const remainder = totalMinor % count;
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
}

export function calculateCompletionDate(firstDueDate: string, count: number): string {
  if (!Number.isInteger(count) || count <= 0) {
    throw new Error('El número de mensualidades debe ser un entero positivo.');
  }
  return addMonths(firstDueDate, count - 1);
}

export function calculateMonthlyAmount(compra: CompraMSI): number {
  return Math.floor(compra.montoTotalCentavos / compra.mesesAPagar);
}

export function calculateInstallments(
  compra: CompraMSI,
  asOfDate = formatDate(new Date())
): Installment[] {
  parseDate(asOfDate);
  const amounts = calculateInstallmentAmounts(compra.montoTotalCentavos, compra.mesesAPagar);
  const manuallyPaidInstallments = new Set(compra.manuallyPaidInstallments ?? []);
  return amounts.map((amountMinor, index) => {
    const dueDate = addMonths(compra.fechaPrimerCargo, index);
    const paidManually = manuallyPaidInstallments.has(index + 1);
    const coveredByDate = dueDate < asOfDate;
    const status: InstallmentStatus = dueDate < asOfDate
      ? 'elapsed'
      : dueDate === asOfDate
        ? 'current'
        : 'upcoming';
    return { number: index + 1, dueDate, amountMinor, status, paidManually, coveredByDate };
  });
}

export function calculateFinancialSummary(
  compra: CompraMSI,
  asOfDate = formatDate(new Date())
): CompraFinancialSummary {
  const installments = calculateInstallments(compra, asOfDate);
  const elapsedInstallments = installments.filter((item) => item.status === 'elapsed').length;
  const coveredInstallments = installments.filter((item) => item.coveredByDate || item.paidManually).length;
  const remaining = installments.filter((item) => !item.coveredByDate && !item.paidManually);

  return {
    monthlyAmountMinor: calculateMonthlyAmount(compra),
    elapsedInstallments,
    coveredInstallments,
    remainingInstallments: remaining.length,
    remainingDebtMinor: remaining.reduce((total, item) => total + item.amountMinor, 0),
    completionDate: installments[installments.length - 1].dueDate,
    installments,
  };
}

export function calculateActiveMonthlyCommitment(
  compras: CompraMSI[],
  asOfDate = formatDate(new Date())
): number {
  const month = asOfDate.slice(0, 7);
  return compras
    .filter((compra) => compra.estado === 'active')
    .flatMap((compra) => calculateInstallments(compra, asOfDate))
    .filter((installment) => installment.dueDate.startsWith(month) && !installment.coveredByDate && !installment.paidManually)
    .reduce((total, installment) => total + installment.amountMinor, 0);
}

export function calculateActiveRemainingDebt(
  compras: CompraMSI[],
  asOfDate = formatDate(new Date())
): number {
  return compras
    .filter((compra) => compra.estado === 'active')
    .reduce((total, compra) => total + calculateFinancialSummary(compra, asOfDate).remainingDebtMinor, 0);
}

export function isCompraFinished(compra: CompraMSI, asOfDate = formatDate(new Date())): boolean {
  return calculateFinancialSummary(compra, asOfDate).remainingInstallments === 0;
}

export function calculateUpcomingCharges(
  compras: CompraMSI[],
  asOfDate = formatDate(new Date()),
  _daysAhead = 30
): UpcomingCharge[] {
  const year = Number(asOfDate.slice(0, 4));
  const month = Number(asOfDate.slice(5, 7)) - 1;
  const monthStart = formatDate(new Date(Date.UTC(year, month, 1))).slice(0, 7);
  return compras
    .filter((compra) => compra.estado === 'active')
    .flatMap((compra) => calculateInstallments(compra, asOfDate)
      .filter((installment) => installment.dueDate.startsWith(monthStart) && !installment.coveredByDate && !installment.paidManually)
      .map((installment) => ({ ...installment, compraId: compra.id, nombreProducto: compra.nombreProducto, totalInstallments: compra.mesesAPagar })))
    .sort((first, second) => first.dueDate.localeCompare(second.dueDate) || first.compraId - second.compraId);
}

export function calculateMonthlyProjection(
  compras: CompraMSI[],
  startDate = formatDate(new Date())
): MonthlyProjection[] {
  const startMonth = startDate.slice(0, 7);
  const activeCharges = compras
    .filter((compra) => compra.estado === 'active')
    .flatMap((compra) => calculateInstallments(compra, startDate))
    .filter((installment) => !installment.coveredByDate && !installment.paidManually);

  const chargeMonths = Array.from(new Set(
    activeCharges
      .map((installment) => installment.dueDate.slice(0, 7))
      .filter((month) => month >= startMonth)
  )).sort();

  return chargeMonths.map((month) => {
    const charges = activeCharges.filter((installment) => installment.dueDate.startsWith(month));
    return {
      month,
      totalMinor: charges.reduce((total, charge) => total + charge.amountMinor, 0),
      chargeCount: charges.length,
    };
  });
}
