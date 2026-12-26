import type { NuevaCompraMSI } from '../features/compras/types';

export type CompraValidationErrors = Partial<Record<keyof NuevaCompraMSI, string>>;

export function validateCompra(input: NuevaCompraMSI): CompraValidationErrors {
	const errors: CompraValidationErrors = {};
	if (!input.nombreProducto.trim()) errors.nombreProducto = 'Escribe el nombre del producto.';
	if (!Number.isInteger(input.montoTotalCentavos) || input.montoTotalCentavos <= 0) {
		errors.montoTotalCentavos = 'El monto debe ser mayor que cero.';
	}
	if (!Number.isInteger(input.mesesAPagar) || input.mesesAPagar <= 0) {
		errors.mesesAPagar = 'Indica un número de meses válido.';
	}
	if (!/^\d{4}-\d{2}-\d{2}$/.test(input.fechaCompra)) {
		errors.fechaCompra = 'Usa el formato AAAA-MM-DD.';
	}
	if (!/^\d{4}-\d{2}-\d{2}$/.test(input.fechaPrimerCargo)) {
		errors.fechaPrimerCargo = 'Usa el formato AAAA-MM-DD.';
	} else if (
		/^\d{4}-\d{2}-\d{2}$/.test(input.fechaCompra) &&
		input.fechaPrimerCargo <= input.fechaCompra
	) {
		errors.fechaPrimerCargo = 'La fecha del primer cargo debe ser posterior a la fecha de compra.';
	}
	return errors;
}

export function parseMoneyToMinor(value: string): number {
	const normalized = normalizeMoneyInput(value);
	if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return 0;
	return Math.round(Number(normalized) * 100);
}

export function normalizeMoneyInput(value: string): string {
	const cleaned = value.replace(/[^\d.,]/g, '');
	const decimalPoint = cleaned.lastIndexOf('.');

	if (decimalPoint >= 0) {
		const integer = cleaned.slice(0, decimalPoint).replace(/\D/g, '') || '0';
		const fraction = cleaned.slice(decimalPoint + 1).replace(/\D/g, '').slice(0, 2);
		return `${integer}.${fraction}`;
	}

	const comma = cleaned.lastIndexOf(',');
	if (comma >= 0) {
		const integer = cleaned.slice(0, comma).replace(/\D/g, '') || '0';
		const fraction = cleaned.slice(comma + 1).replace(/\D/g, '');
		const hasGroupedThousands = cleaned.indexOf(',') !== comma || fraction.length >= 3;
		if (hasGroupedThousands) return cleaned.replace(/\D/g, '');
		return `${integer}.${fraction.slice(0, 2)}`;
	}

	return cleaned.replace(/\D/g, '');
}

export function formatMoneyInput(value: string): string {
	const normalized = normalizeMoneyInput(value);
	if (!normalized) return '';

	const [integer, fraction] = normalized.split('.');
	const groupedInteger = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
	return `$${groupedInteger}${fraction === undefined ? '' : `.${fraction}`}`;
}

export function formatMinorAsInput(value: number): string {
	return (value / 100).toFixed(2);
}
