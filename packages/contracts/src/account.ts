/**
 * RepRhythm account numbers (the only credential).
 *
 * 6 random digits, shown as "482 913" (owner's choice: easy to type).
 * Generated with a CSPRNG; easy patterns (repeats, runs, 123456-style) are
 * skipped. With only 10^6 codes, safety comes from the server: numbers are
 * stored as HMACs and wrong guesses are tightly rate-limited.
 */

export const ACCOUNT_NUMBER_DIGITS = 6;

/** Strip spaces/dashes; returns null when the input is not 6 digits. */
export function normalizeAccountNumber(input: string): string | null {
  const digits = input.replace(/[\s-]/g, '');
  if (!/^\d+$/.test(digits) || digits.length !== ACCOUNT_NUMBER_DIGITS) return null;
  return digits;
}

export function isValidAccountNumber(input: string): boolean {
  return normalizeAccountNumber(input) !== null;
}

export function formatAccountNumber(digits: string): string {
  const d = digits.replace(/\D/g, '');
  return d.length === 6 ? `${d.slice(0, 3)} ${d.slice(3)}` : d;
}

/** Codes people tend to guess first: few distinct digits, runs, mirrors, repeats. */
export function isGuessablePattern(d: string): boolean {
  if (new Set(d).size <= 2) return true; // 111111, 121212, 112211
  let up = true;
  let down = true;
  for (let i = 1; i < d.length; i++) {
    const diff = Number(d[i]) - Number(d[i - 1]);
    if (diff !== 1 && diff !== -9) up = false;
    if (diff !== -1 && diff !== 9) down = false;
  }
  if (up || down) return true; // 123456, 890123, 654321
  if (d.slice(0, 3) === d.slice(3)) return true; // 123123
  if (d === [...d].reverse().join('')) return true; // 123321
  if (/^(19|20)\d\d$/.test(d.slice(2)) || /^(19|20)\d\d/.test(d)) return true; // years
  return false;
}

export function generateAccountNumber(rand: (bytes: Uint8Array) => Uint8Array = (b) => crypto.getRandomValues(b)): string {
  for (;;) {
    let n = '';
    while (n.length < ACCOUNT_NUMBER_DIGITS) {
      for (const byte of rand(new Uint8Array(16))) {
        if (byte >= 250) continue; // rejection sampling for uniform digits
        n += String(byte % 10);
        if (n.length === ACCOUNT_NUMBER_DIGITS) break;
      }
    }
    if (!isGuessablePattern(n)) return n;
  }
}
