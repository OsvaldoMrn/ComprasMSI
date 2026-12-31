import type { SQLiteDatabase } from 'expo-sqlite';

import type { CompraMSI, NuevaCompraMSI } from '../../features/compras/types';

type CompraRow = {
  id: number;
  description: string;
  amount_minor: number;
  transaction_date: string;
  first_due_date: string;
  installment_count: number;
  account_id: number | null;
  account_name: string | null;
  merchant_name: string | null;
  category_id: number | null;
  category_name: string | null;
  archived_at: string | null;
};

type ManuallyPaidInstallmentRow = {
  transaction_id: number;
  installment_number: number;
};

function mapCompra(row: CompraRow): CompraMSI {
  return {
    id: row.id,
    nombreProducto: row.description,
    montoTotalCentavos: row.amount_minor,
    mesesAPagar: row.installment_count,
    fechaCompra: row.transaction_date,
    fechaPrimerCargo: row.first_due_date,
    tarjetaId: row.account_id,
    categoriaId: row.category_id,
    tarjetaNombre: row.account_name,
    comercioNombre: row.merchant_name,
    categoriaNombre: row.category_name,
    estado: row.archived_at ? 'archived' : 'active',
  };
}

const PURCHASE_QUERY = `
  SELECT
    t.id,
    t.description,
    t.amount_minor,
    t.transaction_date,
    p.first_due_date,
    p.installment_count,
    a.id AS account_id,
    a.name AS account_name,
    m.name AS merchant_name,
    c.id AS category_id,
    c.name AS category_name,
    t.archived_at
  FROM transactions t
  JOIN installment_plans p ON p.transaction_id = t.id
  LEFT JOIN financial_accounts a ON a.id = t.account_id
  LEFT JOIN merchants m ON m.id = t.merchant_id
  LEFT JOIN categories c ON c.id = t.category_id
`;

export async function listCompras(
  database: SQLiteDatabase,
  includeArchived = false
): Promise<CompraMSI[]> {
  const rows = await database.getAllAsync<CompraRow>(
    `${PURCHASE_QUERY}${includeArchived ? '' : ' WHERE t.archived_at IS NULL'} ORDER BY t.transaction_date DESC, t.id DESC`
  );
  const compras = rows.map(mapCompra);
  if (compras.length === 0) return compras;

  const paidRows = await database.getAllAsync<ManuallyPaidInstallmentRow>(
    `SELECT p.transaction_id, i.installment_number
     FROM installment_plans p
     JOIN installments i ON i.installment_plan_id = p.id
     WHERE i.paid_at IS NOT NULL`
  );
  const paidByCompra = new Map<number, number[]>();
  for (const row of paidRows) {
    const numbers = paidByCompra.get(row.transaction_id) ?? [];
    numbers.push(row.installment_number);
    paidByCompra.set(row.transaction_id, numbers);
  }

  return compras.map((compra) => ({
    ...compra,
    manuallyPaidInstallments: paidByCompra.get(compra.id) ?? [],
  }));
}

export async function getCompraById(
  database: SQLiteDatabase,
  id: number
): Promise<CompraMSI | null> {
  const row = await database.getFirstAsync<CompraRow>(
    `${PURCHASE_QUERY} WHERE t.id = ?`,
    id
  );
  if (!row) return null;

  const paidRows = await database.getAllAsync<ManuallyPaidInstallmentRow>(
    `SELECT p.transaction_id, i.installment_number
     FROM installment_plans p
     JOIN installments i ON i.installment_plan_id = p.id
     WHERE p.transaction_id = ? AND i.paid_at IS NOT NULL`,
    id
  );
  return { ...mapCompra(row), manuallyPaidInstallments: paidRows.map((item) => item.installment_number) };
}

export async function setInstallmentManuallyPaid(
  database: SQLiteDatabase,
  transactionId: number,
  installmentNumber: number,
  paid: boolean
): Promise<void> {
  await database.runAsync(
    `UPDATE installments
     SET paid_at = ?, status = ?, updated_at = ?
     WHERE installment_plan_id = (
       SELECT id FROM installment_plans WHERE transaction_id = ?
     ) AND installment_number = ?`,
    paid ? new Date().toISOString() : null,
    paid ? 'paid' : 'pending',
    new Date().toISOString(),
    transactionId,
    installmentNumber
  );
}

type NameRow = { name: string };
type NameTable = 'financial_accounts' | 'categories' | 'merchants';

async function listActiveNames(database: SQLiteDatabase, table: NameTable): Promise<string[]> {
  const rows = await database.getAllAsync<NameRow>(
    `SELECT name FROM ${table} WHERE archived_at IS NULL ORDER BY name COLLATE NOCASE`
  );
  const seen = new Set<string>();

  return rows.flatMap(({ name }) => {
    const trimmedName = name.trim();
    const normalizedName = trimmedName.toLocaleLowerCase();
    if (!trimmedName || seen.has(normalizedName)) return [];
    seen.add(normalizedName);
    return [trimmedName];
  });
}

export function listFinancialAccountNames(database: SQLiteDatabase): Promise<string[]> {
  return listActiveNames(database, 'financial_accounts');
}

export function listCategoryNames(database: SQLiteDatabase): Promise<string[]> {
  return listActiveNames(database, 'categories');
}

export function listMerchantNames(database: SQLiteDatabase): Promise<string[]> {
  return listActiveNames(database, 'merchants');
}

async function archiveActiveName(database: SQLiteDatabase, table: NameTable, name: string): Promise<void> {
  const now = new Date().toISOString();
  await database.runAsync(
    `UPDATE ${table} SET archived_at = ?, updated_at = ? WHERE name = ? COLLATE NOCASE AND archived_at IS NULL`,
    now,
    now,
    name.trim()
  );
}

export function archiveFinancialAccountName(database: SQLiteDatabase, name: string): Promise<void> {
  return archiveActiveName(database, 'financial_accounts', name);
}

export function archiveCategoryName(database: SQLiteDatabase, name: string): Promise<void> {
  return archiveActiveName(database, 'categories', name);
}

export function archiveMerchantName(database: SQLiteDatabase, name: string): Promise<void> {
  return archiveActiveName(database, 'merchants', name);
}

function addMonths(dateValue: string, monthOffset: number): string {
  const date = new Date(`${dateValue}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + monthOffset);
  return date.toISOString().slice(0, 10);
}

function buildInstallmentAmounts(totalMinor: number, count: number): number[] {
  const baseAmount = Math.floor(totalMinor / count);
  const remainder = totalMinor % count;
  return Array.from({ length: count }, (_, index) => baseAmount + (index < remainder ? 1 : 0));
}

export async function createCompra(
  database: SQLiteDatabase,
  input: NuevaCompraMSI
): Promise<number> {
  const now = new Date().toISOString();
  let createdTransactionId = 0;

  await database.withExclusiveTransactionAsync(async (transaction) => {
    let accountId: number | null = null;
    if (input.tarjetaNombre?.trim()) {
      const account = await transaction.getFirstAsync<{ id: number }>(
        'SELECT id FROM financial_accounts WHERE name = ? COLLATE NOCASE AND archived_at IS NULL LIMIT 1',
        input.tarjetaNombre.trim()
      );
      if (account) {
        accountId = account.id;
      } else {
        const result = await transaction.runAsync(
          `INSERT INTO financial_accounts (name, created_at, updated_at)
           VALUES (?, ?, ?)`,
          input.tarjetaNombre.trim(),
          now,
          now
        );
        accountId = result.lastInsertRowId;
      }
    }

    let categoryId: number | null = null;
    if (input.categoriaNombre?.trim()) {
      const category = await transaction.getFirstAsync<{ id: number }>(
        'SELECT id FROM categories WHERE name = ? COLLATE NOCASE AND archived_at IS NULL LIMIT 1',
        input.categoriaNombre.trim()
      );
      if (category) {
        categoryId = category.id;
      } else {
        const result = await transaction.runAsync(
          `INSERT INTO categories (name, created_at, updated_at)
           VALUES (?, ?, ?)`,
          input.categoriaNombre.trim(),
          now,
          now
        );
        categoryId = result.lastInsertRowId;
      }
    }

    let merchantId: number | null = null;
    if (input.comercioNombre?.trim()) {
      const merchant = await transaction.getFirstAsync<{ id: number }>(
        'SELECT id FROM merchants WHERE name = ? COLLATE NOCASE AND archived_at IS NULL LIMIT 1',
        input.comercioNombre.trim()
      );
      if (merchant) {
        merchantId = merchant.id;
      } else {
        const result = await transaction.runAsync(
          `INSERT INTO merchants (name, category_id, created_at, updated_at)
           VALUES (?, ?, ?, ?)`,
          input.comercioNombre.trim(),
          categoryId,
          now,
          now
        );
        merchantId = result.lastInsertRowId;
      }
    }

    const transactionResult = await transaction.runAsync(
      `INSERT INTO transactions (
        account_id, merchant_id, category_id, description, amount_minor,
        transaction_date, posted_date, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      accountId,
      merchantId,
      categoryId,
      input.nombreProducto.trim(),
      input.montoTotalCentavos,
      input.fechaCompra,
      input.fechaCompra,
      now,
      now
    );

    const transactionId = transactionResult.lastInsertRowId;
    createdTransactionId = transactionId;
    await transaction.runAsync(
      `INSERT INTO installment_plans (
        transaction_id, installment_count, first_due_date, total_principal_minor,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      transactionId,
      input.mesesAPagar,
      input.fechaPrimerCargo,
      input.montoTotalCentavos,
      now,
      now
    );

    const plan = await transaction.getFirstAsync<{ id: number }>(
      'SELECT id FROM installment_plans WHERE transaction_id = ?',
      transactionId
    );
    if (!plan) {
      throw new Error('No se pudo crear el plan de mensualidades.');
    }

    const amounts = buildInstallmentAmounts(input.montoTotalCentavos, input.mesesAPagar);
    for (const [index, amount] of amounts.entries()) {
      await transaction.runAsync(
        `INSERT INTO installments (
          installment_plan_id, installment_number, due_date, principal_minor,
          total_minor, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        plan.id,
        index + 1,
        addMonths(input.fechaPrimerCargo, index),
        amount,
        amount,
        now,
        now
      );
    }

  });

  return createdTransactionId;
}

export async function updateCompra(
  database: SQLiteDatabase,
  id: number,
  input: NuevaCompraMSI
): Promise<void> {
  const now = new Date().toISOString();
  await database.withExclusiveTransactionAsync(async (transaction) => {
    let accountId: number | null = null;
    if (input.tarjetaNombre?.trim()) {
      const account = await transaction.getFirstAsync<{ id: number }>(
        'SELECT id FROM financial_accounts WHERE name = ? COLLATE NOCASE AND archived_at IS NULL LIMIT 1',
        input.tarjetaNombre.trim()
      );
      if (account) {
        accountId = account.id;
      } else {
        const result = await transaction.runAsync(
          'INSERT INTO financial_accounts (name, created_at, updated_at) VALUES (?, ?, ?)',
          input.tarjetaNombre.trim(), now, now
        );
        accountId = result.lastInsertRowId;
      }
    }

    let categoryId: number | null = null;
    if (input.categoriaNombre?.trim()) {
      const category = await transaction.getFirstAsync<{ id: number }>(
        'SELECT id FROM categories WHERE name = ? COLLATE NOCASE AND archived_at IS NULL LIMIT 1',
        input.categoriaNombre.trim()
      );
      if (category) {
        categoryId = category.id;
      } else {
        const result = await transaction.runAsync(
          'INSERT INTO categories (name, created_at, updated_at) VALUES (?, ?, ?)',
          input.categoriaNombre.trim(), now, now
        );
        categoryId = result.lastInsertRowId;
      }
    }

    let merchantId: number | null = null;
    if (input.comercioNombre?.trim()) {
      const merchant = await transaction.getFirstAsync<{ id: number }>(
        'SELECT id FROM merchants WHERE name = ? COLLATE NOCASE AND archived_at IS NULL LIMIT 1',
        input.comercioNombre.trim()
      );
      if (merchant) {
        merchantId = merchant.id;
      } else {
        const result = await transaction.runAsync(
          'INSERT INTO merchants (name, category_id, created_at, updated_at) VALUES (?, ?, ?, ?)',
          input.comercioNombre.trim(), categoryId, now, now
        );
        merchantId = result.lastInsertRowId;
      }
    }

    await transaction.runAsync(
      `UPDATE transactions SET account_id = ?, merchant_id = ?, category_id = ?,
       description = ?, amount_minor = ?, transaction_date = ?, posted_date = ?, updated_at = ?
       WHERE id = ? AND archived_at IS NULL`,
      accountId, merchantId, categoryId, input.nombreProducto.trim(),
      input.montoTotalCentavos, input.fechaCompra, input.fechaCompra, now, id
    );

    const plan = await transaction.getFirstAsync<{ id: number }>(
      'SELECT id FROM installment_plans WHERE transaction_id = ?', id
    );
    if (!plan) throw new Error('No se encontró el plan de mensualidades.');

    await transaction.runAsync(
      `UPDATE installment_plans
       SET installment_count = ?, first_due_date = ?, total_principal_minor = ?, updated_at = ?
       WHERE id = ?`,
      input.mesesAPagar, input.fechaPrimerCargo, input.montoTotalCentavos, now, plan.id
    );
    const manuallyPaidRows = await transaction.getAllAsync<{
      installment_number: number;
      paid_at: string;
    }>(
      'SELECT installment_number, paid_at FROM installments WHERE installment_plan_id = ? AND paid_at IS NOT NULL',
      plan.id
    );
    const manuallyPaidByNumber = new Map(manuallyPaidRows.map((row) => [row.installment_number, row.paid_at]));
    await transaction.runAsync('DELETE FROM installments WHERE installment_plan_id = ?', plan.id);

    const amounts = buildInstallmentAmounts(input.montoTotalCentavos, input.mesesAPagar);
    for (const [index, amount] of amounts.entries()) {
      const paidAt = manuallyPaidByNumber.get(index + 1) ?? null;
      await transaction.runAsync(
        `INSERT INTO installments (
          installment_plan_id, installment_number, due_date, principal_minor,
          total_minor, status, paid_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        plan.id, index + 1, addMonths(input.fechaPrimerCargo, index), amount, amount,
        paidAt ? 'paid' : 'pending', paidAt, now, now
      );
    }
  });
}

export async function deleteCompra(database: SQLiteDatabase, id: number): Promise<void> {
  await database.withExclusiveTransactionAsync(async (transaction) => {
    const plan = await transaction.getFirstAsync<{ id: number }>(
      'SELECT id FROM installment_plans WHERE transaction_id = ?',
      id
    );

    if (plan) {
      await transaction.runAsync(
        `DELETE FROM payment_allocations
         WHERE installment_id IN (
           SELECT id FROM installments WHERE installment_plan_id = ?
         )`,
        plan.id
      );
      await transaction.runAsync('DELETE FROM installments WHERE installment_plan_id = ?', plan.id);
      await transaction.runAsync('DELETE FROM installment_plans WHERE id = ?', plan.id);
    }

    await transaction.runAsync('DELETE FROM transactions WHERE id = ?', id);
  });
}

export type ComprasRepository = {
  list: typeof listCompras;
  getById: typeof getCompraById;
  create: typeof createCompra;
  update: typeof updateCompra;
  remove: typeof deleteCompra;
};
