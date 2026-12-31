export function getLocalDateISO(date = new Date()): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${year}-${month}-${day}`;
}

export function addMonthsToISODate(dateValue: string, monthOffset: number): string {
	const date = parseDateISOToLocalDate(dateValue);
	const targetMonth = date.getMonth() + monthOffset;
	const targetYear = date.getFullYear() + Math.floor(targetMonth / 12);
	const normalizedMonth = ((targetMonth % 12) + 12) % 12;
	const lastDay = new Date(targetYear, normalizedMonth + 1, 0).getDate();
	const targetDay = Math.min(date.getDate(), lastDay);
	const target = new Date(targetYear, normalizedMonth, targetDay);
	return getLocalDateISO(target);
}

export function parseDateISOToLocalDate(value: string): Date {
	const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
	if (!match) throw new RangeError('Expected a date in YYYY-MM-DD format.');

	const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
	if (getLocalDateISO(date) !== value) throw new RangeError('Invalid calendar date.');
	return date;
}

export function formatDateInput(value: string): string {
	const isoMatch = value.match(/^(\d{4})[- ](\d{2})[- ](\d{2})$/);
	if (isoMatch) return `${isoMatch[3]} ${isoMatch[2]} ${isoMatch[1]}`;

	const digits = value.replace(/\D/g, '').slice(0, 8);
	if (digits.length <= 2) return digits;
	if (digits.length <= 4) return `${digits.slice(0, 2)} ${digits.slice(2)}`;
	return `${digits.slice(0, 2)} ${digits.slice(2, 4)} ${digits.slice(4)}`;
}

export function formatDateForInput(value: string): string {
	const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
	return match ? `${match[3]} ${match[2]} ${match[1]}` : formatDateInput(value);
}
export function formatDateLong(value: string): string {
	try {
		return new Intl.DateTimeFormat('es-MX', {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			year: 'numeric',
		}).format(parseDateISOToLocalDate(value));
	} catch {
		return formatDateForInput(value);
	}
}

export function formatDateReadable(value: string): string {
	try {
		return new Intl.DateTimeFormat('es-MX', {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
		}).format(parseDateISOToLocalDate(value));
	} catch {
		return formatDateForInput(value);
	}
}

export function formatMonthLong(value: string): string {
	const match = value.match(/^(\d{4})-(\d{2})$/);
	if (!match) return value;
	const date = new Date(Number(match[1]), Number(match[2]) - 1, 1);
	return new Intl.DateTimeFormat('es-MX', {
		month: 'long',
		year: 'numeric',
	}).format(date);
}
export function parseDateInputToISO(value: string): string {
	const isoMatch = value.match(/^(\d{4})[- ](\d{2})[- ](\d{2})$/);
	if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

	const digits = value.replace(/\D/g, '').slice(0, 8);
	if (digits.length !== 8) return value;
	return `${digits.slice(4)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
}
