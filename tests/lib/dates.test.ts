import { describe, expect, it } from 'vitest';

import { getLocalDateISO, parseDateISOToLocalDate } from '../../src/lib/dates';

describe('date helpers', () => {
  it('round-trips an ISO date through local date components', () => {
    const date = parseDateISOToLocalDate('2026-03-08');

    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(2);
    expect(date.getDate()).toBe(8);
    expect(getLocalDateISO(date)).toBe('2026-03-08');
  });

  it('rejects malformed or impossible ISO dates', () => {
    expect(() => parseDateISOToLocalDate('2026-3-08')).toThrow(RangeError);
    expect(() => parseDateISOToLocalDate('2026-02-30')).toThrow(RangeError);
  });
});