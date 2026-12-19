import { describe, expect, it } from 'vitest';
import { formatAccountNumber, generateAccountNumber, isValidAccountNumber, normalizeAccountNumber } from '../src/account.js';

describe('account numbers', () => {
  it('generates 20-digit numbers with a valid check digit', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const n = generateAccountNumber();
      expect(n).toMatch(/^[1-9]\d{19}$/);
      expect(isValidAccountNumber(n)).toBe(true);
      seen.add(n);
    }
    expect(seen.size).toBe(500);
  });
  it('accepts grouped input and rejects typos and swaps', () => {
    const n = generateAccountNumber();
    expect(isValidAccountNumber(formatAccountNumber(n))).toBe(true);
    expect(formatAccountNumber(n)).toMatch(/^\d{4}( \d{4}){4}$/);
    const typo = n.slice(0, 5) + String((Number(n[5]) + 1) % 10) + n.slice(6);
    expect(isValidAccountNumber(typo)).toBe(false);
    for (let i = 1; i < 19; i++) {
      if (n[i] === n[i + 1]) continue;
      const swapped = n.slice(0, i) + n[i + 1] + n[i] + n.slice(i + 2);
      expect(isValidAccountNumber(swapped)).toBe(false);
    }
  });
  it('rejects wrong lengths', () => {
    expect(normalizeAccountNumber('1234')).toBeNull();
    expect(isValidAccountNumber('1234 5678')).toBe(false);
  });
});
