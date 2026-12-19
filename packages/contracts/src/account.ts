/**
 * RepRhythm account numbers (the only credential).
 *
 * 20 digits shown as five groups of four: 19 random digits + 1 Damm check
 * digit. ~63 bits of randomness; the check digit catches every single-digit
 * typo and adjacent swap before a guess counts against the rate limit.
 * Never sequential, never derived from personal data.
 */

const DAMM: readonly (readonly number[])[] = [
  [0, 3, 1, 7, 5, 9, 8, 6, 4, 2],
  [7, 0, 9, 2, 1, 5, 4, 8, 6, 3],
  [4, 2, 0, 6, 8, 7, 1, 3, 5, 9],
  [1, 7, 5, 0, 9, 8, 3, 4, 2, 6],
  [6, 1, 2, 3, 0, 4, 5, 9, 7, 8],
  [3, 6, 7, 4, 2, 0, 9, 5, 8, 1],
  [5, 8, 6, 9, 7, 2, 0, 1, 3, 4],
  [8, 9, 4, 5, 3, 6, 2, 0, 1, 7],
  [9, 4, 3, 8, 6, 1, 7, 2, 0, 5],
  [2, 5, 8, 1, 4, 3, 6, 7, 9, 0],
];

export const ACCOUNT_NUMBER_DIGITS = 20;

export function dammCheckDigit(digits: string): number {
  let interim = 0;
  for (const ch of digits) interim = DAMM[interim]![Number(ch)]!;
  return interim;
}

/** Strip spaces/dashes; returns null when the input is not 20 digits. */
export function normalizeAccountNumber(input: string): string | null {
  const digits = input.replace(/[\s-]/g, '');
  if (!/^\d+$/.test(digits) || digits.length !== ACCOUNT_NUMBER_DIGITS) return null;
  return digits;
}

export function isValidAccountNumber(input: string): boolean {
  const digits = normalizeAccountNumber(input);
  return digits !== null && dammCheckDigit(digits) === 0 && digits[0] !== '0';
}

export function formatAccountNumber(digits: string): string {
  return digits.replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** Generate with a CSPRNG (crypto.getRandomValues). First digit is never 0. */
export function generateAccountNumber(rand: (bytes: Uint8Array) => Uint8Array = (b) => crypto.getRandomValues(b)): string {
  let body = '';
  while (body.length < ACCOUNT_NUMBER_DIGITS - 1) {
    const buf = rand(new Uint8Array(32));
    for (const byte of buf) {
      if (byte >= 250) continue; // rejection sampling for uniform digits
      const d = byte % 10;
      if (body.length === 0 && d === 0) continue;
      body += String(d);
      if (body.length === ACCOUNT_NUMBER_DIGITS - 1) break;
    }
  }
  return body + String(dammCheckDigit(body));
}
