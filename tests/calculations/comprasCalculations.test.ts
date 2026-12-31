import { describe, expect, it } from 'vitest';

import { calculateActiveMonthlyCommitment, calculateActiveRemainingDebt, calculateFinancialSummary, calculateInstallments, calculateMonthlyProjection, calculateUpcomingCharges } from '../../src/features/compras/calculations';
import { addMonthsToISODate } from '../../src/lib/dates';
import type { CompraMSI } from '../../src/features/compras/types';

const purchase: CompraMSI = {
  id: 1,
  nombreProducto: 'PS5',
  montoTotalCentavos: 10000,
  mesesAPagar: 3,
  fechaCompra: '2026-01-10',
  fechaPrimerCargo: '2026-02-28',
  tarjetaId: null,
  categoriaId: null,
  tarjetaNombre: null,
  comercioNombre: null,
  categoriaNombre: null,
  estado: 'active',
};

describe('Compra MSI calculations', () => {
  it('distributes remaining cents without losing money', () => {
    const installments = calculateInstallments({ ...purchase, montoTotalCentavos: 10001 }, '2026-01-01');
    expect(installments.map((item) => item.amountMinor)).toEqual([3334, 3334, 3333]);
    expect(installments.reduce((total, item) => total + item.amountMinor, 0)).toBe(10001);
  });

  it('calculates progress and remaining debt before the first charge', () => {
    const summary = calculateFinancialSummary(purchase, '2026-02-01');
    expect(summary.elapsedInstallments).toBe(0);
    expect(summary.remainingInstallments).toBe(3);
    expect(summary.remainingDebtMinor).toBe(10000);
  });

  it('marks the current charge on its due date', () => {
    const summary = calculateFinancialSummary(purchase, '2026-02-28');
    expect(summary.elapsedInstallments).toBe(0);
    expect(summary.installments[0].status).toBe('current');
    expect(summary.installments[0].coveredByDate).toBe(false);
    expect(summary.installments[0].paidManually).toBe(false);
  });

  it('automatically covers a charge the day after its due date without marking it manually', () => {
    const installments = calculateInstallments(purchase, '2026-03-01');
    expect(installments[0].coveredByDate).toBe(true);
    expect(installments[0].paidManually).toBe(false);
  });

  it('clamps dates correctly when adding months from the end of a month', () => {
    const installments = calculateInstallments(purchase, '2026-01-01');
    expect(installments.map((item) => item.dueDate)).toEqual([
      '2026-02-28',
      '2026-03-28',
      '2026-04-28',
    ]);
  });

  it('handles 31st-day purchases consistently across short and leap-year months', () => {
    expect(addMonthsToISODate('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsToISODate('2026-01-31', 2)).toBe('2026-03-31');
    expect(addMonthsToISODate('2028-01-31', 1)).toBe('2028-02-29');
  });

  it('reports no remaining debt after the final charge has elapsed', () => {
    const summary = calculateFinancialSummary(purchase, '2026-05-01');
    expect(summary.elapsedInstallments).toBe(3);
    expect(summary.remainingInstallments).toBe(0);
    expect(summary.remainingDebtMinor).toBe(0);
    expect(summary.completionDate).toBe('2026-04-28');
  });

  it('calculates the current monthly commitment across active purchases', () => {
    const secondPurchase = { ...purchase, id: 2, montoTotalCentavos: 6000, mesesAPagar: 6 };
    expect(calculateActiveMonthlyCommitment([purchase, secondPurchase], '2026-02-01')).toBe(3334 + 1000);
  });

  it('subtracts manually paid installments from debt and monthly projections without moving the planned end date', () => {
    const manuallyPaidPurchase = { ...purchase, manuallyPaidInstallments: [1] };
    const summary = calculateFinancialSummary(manuallyPaidPurchase, '2026-02-01');

    expect(summary.coveredInstallments).toBe(1);
    expect(summary.remainingInstallments).toBe(2);
    expect(summary.remainingDebtMinor).toBe(6666);
    expect(summary.completionDate).toBe('2026-04-28');
    expect(calculateActiveMonthlyCommitment([manuallyPaidPurchase], '2026-02-01')).toBe(0);
    expect(calculateMonthlyProjection([manuallyPaidPurchase], '2026-02-01').map((month) => month.month)).toEqual([
      '2026-03',
      '2026-04',
    ]);
  });

  it('excludes archived purchases from aggregate debt metrics', () => {
    const archivedPurchase = { ...purchase, estado: 'archived' as const };
    expect(calculateActiveRemainingDebt([purchase, archivedPurchase], '2026-02-01')).toBe(10000);
  });

  it('lists charges from the current calendar month', () => {
    const charges = calculateUpcomingCharges([purchase], '2026-02-01', 60);
    expect(charges.map((charge) => charge.dueDate)).toEqual(['2026-02-28']);
    expect(charges[0].nombreProducto).toBe('PS5');
  });

  it('projects only calendar months that contain charges', () => {
    const projection = calculateMonthlyProjection([purchase], '2026-02-01');
    expect(projection.map((month) => month.month)).toEqual(['2026-02', '2026-03', '2026-04']);
    expect(projection.map((month) => month.totalMinor)).toEqual([3334, 3333, 3333]);
    expect(projection.map((month) => month.chargeCount)).toEqual([1, 1, 1]);
  });
});
