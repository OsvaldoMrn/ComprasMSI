import { describe, expect, it } from 'vitest';

import { formatMoneyInput, normalizeMoneyInput, parseMoneyToMinor, validateCompra } from '../../src/lib/validation';
import type { NuevaCompraMSI } from '../../src/features/compras/types';

const validCompra: NuevaCompraMSI = {
  nombreProducto: 'PS5',
  montoTotalCentavos: 1200000,
  mesesAPagar: 12,
  fechaCompra: '2026-06-15',
  fechaPrimerCargo: '2026-07-15',
};

describe('validateCompra date order', () => {
  it('requires the first charge date to be after the purchase date', () => {
    expect(validateCompra({ ...validCompra, fechaPrimerCargo: '2026-06-14' }).fechaPrimerCargo)
      .toBe('La fecha del primer cargo debe ser posterior a la fecha de compra.');
    expect(validateCompra({ ...validCompra, fechaPrimerCargo: '2026-06-15' }).fechaPrimerCargo)
      .toBe('La fecha del primer cargo debe ser posterior a la fecha de compra.');
  });

  it('accepts a first charge date after the purchase date', () => {
    expect(validateCompra(validCompra).fechaPrimerCargo).toBeUndefined();
  });
});

describe('money input formatting', () => {
  it('adds a currency sign and groups thousands while preserving decimals being entered', () => {
    expect(formatMoneyInput('4000')).toBe('$4,000');
    expect(formatMoneyInput('4000.5')).toBe('$4,000.5');
    expect(formatMoneyInput('4000.')).toBe('$4,000.');
  });

  it('parses formatted display values to minor units', () => {
    expect(parseMoneyToMinor('$4,000')).toBe(400000);
    expect(parseMoneyToMinor('$4,000.25')).toBe(400025);
    expect(parseMoneyToMinor('4,50')).toBe(450);
  });

  it('keeps auto-inserted grouping commas from becoming decimal separators', () => {
    expect(normalizeMoneyInput('$1,2000')).toBe('12000');
    expect(formatMoneyInput(normalizeMoneyInput('$1,2000'))).toBe('$12,000');
  });
});