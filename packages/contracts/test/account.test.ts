import { describe, expect, it } from 'vitest';
import { formatAccountNumber, generateAccountNumber, isGuessablePattern, isValidAccountNumber, normalizeAccountNumber } from '../src/account.js';

describe('account numbers', () => {
  it('generates 6-digit numbers without guessable patterns', () => {
    for (let i = 0; i < 2000; i++) {
      const n = generateAccountNumber();
      expect(n).toMatch(/^\d{6}$/);
      expect(isGuessablePattern(n)).toBe(false);
    }
  });
  it('flags common patterns', () => {
    for (const p of ['111111', '123456', '654321', '890123', '121212', '123123', '123321', '201990', '199012']) expect(isGuessablePattern(p)).toBe(true);
    expect(isGuessablePattern('482913')).toBe(false);
  });
  it('accepts grouped input and rejects wrong lengths', () => {
    expect(formatAccountNumber('482913')).toBe('482 913');
    expect(normalizeAccountNumber('482 913')).toBe('482913');
    expect(isValidAccountNumber('482-913')).toBe(true);
    expect(normalizeAccountNumber('1234')).toBeNull();
    expect(isValidAccountNumber('1234 5678')).toBe(false);
  });
});
