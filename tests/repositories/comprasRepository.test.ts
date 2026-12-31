import { describe, expect, it } from 'vitest';

import type { SQLiteDatabase } from 'expo-sqlite';
import {
  archiveCategoryName,
  archiveFinancialAccountName,
  archiveMerchantName,
  deleteCompra,
  listCategoryNames,
  listFinancialAccountNames,
  listMerchantNames,
  setInstallmentManuallyPaid,
} from '../../src/database/repositories/comprasRepository';

describe('Compras repository', () => {
  it.todo('persists and retrieves an MSI purchase');

  it('archives names case-insensitively for all autocomplete tables', async () => {
    const runs: Array<{ query: string; values: unknown[] }> = [];
    const database = {
      runAsync: async (query: string, ...values: unknown[]) => {
        runs.push({ query, values });
      },
    } as unknown as SQLiteDatabase;

    await archiveFinancialAccountName(database, ' BBVA ');
    await archiveCategoryName(database, 'Tecnologia');
    await archiveMerchantName(database, 'Amazon');

    expect(runs).toHaveLength(3);
    expect(runs[0].query).toContain('UPDATE financial_accounts');
    expect(runs[1].query).toContain('UPDATE categories');
    expect(runs[2].query).toContain('UPDATE merchants');
    for (const run of runs) {
      expect(run.query).toContain('name = ? COLLATE NOCASE');
      expect(run.query).toContain('archived_at IS NULL');
    }
  });

  it('stores and clears a manual installment payment', async () => {
    const writes: Array<{ query: string; values: unknown[] }> = [];
    const database = {
      runAsync: async (query: string, ...values: unknown[]) => {
        writes.push({ query, values });
      },
    } as unknown as SQLiteDatabase;

    await setInstallmentManuallyPaid(database, 4, 2, true);
    await setInstallmentManuallyPaid(database, 4, 2, false);

    expect(writes).toHaveLength(2);
    expect(writes[0].query).toContain('WHERE installment_plan_id =');
    expect(writes[0].values[1]).toBe('paid');
    expect(writes[0].values[3]).toBe(4);
    expect(writes[0].values[4]).toBe(2);
    expect(writes[1].values[0]).toBeNull();
    expect(writes[1].values[1]).toBe('pending');
  });

  it('deletes a purchase and its dependent records in foreign-key order', async () => {
    const queries: string[] = [];
    const transaction = {
      getFirstAsync: async () => ({ id: 12 }),
      runAsync: async (query: string) => {
        queries.push(query);
      },
    };
    const database = {
      withExclusiveTransactionAsync: async (task: (transaction: typeof transaction) => Promise<void>) => task(transaction),
    } as unknown as SQLiteDatabase;

    await deleteCompra(database, 7);

    expect(queries.map((query) => query.match(/DELETE FROM (\w+)/)?.[1])).toEqual([
      'payment_allocations',
      'installments',
      'installment_plans',
      'transactions',
    ]);
  });

  it('lists unique active names for autocomplete options', async () => {
    const queries: string[] = [];
    const database = {
      getAllAsync: async (query: string) => {
        queries.push(query);
        return [{ name: 'BBVA' }, { name: 'bbva' }, { name: ' Nu ' }];
      },
    } as unknown as SQLiteDatabase;

    await expect(listFinancialAccountNames(database)).resolves.toEqual(['BBVA', 'Nu']);
    await expect(listCategoryNames(database)).resolves.toEqual(['BBVA', 'Nu']);
    await expect(listMerchantNames(database)).resolves.toEqual(['BBVA', 'Nu']);
    expect(queries).toEqual([
      expect.stringContaining('FROM financial_accounts'),
      expect.stringContaining('FROM categories'),
      expect.stringContaining('FROM merchants'),
    ]);
  });
});
