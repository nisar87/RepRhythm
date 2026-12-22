/**
 * What this app keeps in localStorage, and who it belongs to.
 *
 * Everything except `rr.pref.*` is private to the signed-in account (token,
 * cached Today, queued sets and finishes, rest timer, setup draft). It is
 * wiped when the session ends (401) and when a different account signs in on
 * the same phone. Queued writes carry the account they were made under and
 * are only ever sent while that same account is signed in.
 */

export const KEYS = {
  token: 'rr.token',
  account: 'rr.account',
  today: 'rr.today',
  nutrition: 'rr.nutrition',
  history: 'rr.history',
  me: 'rr.me',
  outbox: 'rr.outbox',
  finish: 'rr.finishbox',
  start: 'rr.startbox',
} as const;

/** Device preferences, not personal data: kept across accounts. */
const SHARED_PREFIX = 'rr.pref.';
const PENDING_KEYS: readonly string[] = [KEYS.outbox, KEYS.finish, KEYS.start];

interface Owned { account?: string | null }

export const currentAccount = (): string | null => localStorage.getItem(KEYS.account);

/**
 * Tag older builds stored: a hash of the number. Only 10^6 inputs, so it can be
 * reversed; used once to move queued writes to the server's opaque tag, then gone.
 */
export async function legacyAccountTag(number: string): Promise<string> {
  const digits = number.replace(/\D/g, '');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`rr-account:${digits}`));
  return 'acct_' + [...new Uint8Array(hash)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Moves queued writes tagged `from` to `to` (same account, new tag). */
export function retagPending(from: string, to: string) {
  if (from === to) return;
  for (const k of PENDING_KEYS) {
    const list = readList<Owned>(k);
    if (list.some((x) => x.account === from)) writeList(k, list.map((x) => (x.account === from ? { ...x, account: to } : x)));
  }
}

/** The server confirmed which account this session is: switch the stored tag to its opaque one. */
export function adoptAccountRef(ref: string) {
  const cur = currentAccount();
  if (!localStorage.getItem(KEYS.token) || cur === ref) return;
  if (cur) retagPending(cur, ref);
  localStorage.setItem(KEYS.account, ref);
}

function readList<T>(key: string): T[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}
function writeList(key: string, list: unknown[]) {
  if (list.length) localStorage.setItem(key, JSON.stringify(list));
  else localStorage.removeItem(key);
}

/**
 * Removes every private key. With `keepPending`, queued sets and finishes stay
 * (each tagged with its account) so a person whose session lapsed doesn't lose
 * unsynced training; they are sent only if that same account signs back in.
 */
export function wipePrivate({ keepPending = false } = {}) {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k !== null) keys.push(k);
  }
  for (const k of keys) {
    if (k.startsWith(SHARED_PREFIX)) continue;
    if (keepPending && PENDING_KEYS.includes(k)) continue;
    localStorage.removeItem(k);
  }
  if (keepPending) for (const k of PENDING_KEYS) writeList(k, readList<Owned>(k).filter((x) => typeof x.account === 'string' && x.account !== ''));
  sessionStorage.clear();
}

/** The server said this session is no longer valid. */
export const endSession = () => wipePrivate({ keepPending: true });

/**
 * Stores a new session. If it is a different account from the one whose data
 * is on this phone, that data is wiped first; queued writes of any other
 * account are dropped, never sent with this token.
 */
export function beginSession(token: string, account: string) {
  if (currentAccount() !== account) wipePrivate({ keepPending: true });
  for (const k of PENDING_KEYS) writeList(k, readList<Owned>(k).filter((x) => x.account === account));
  localStorage.setItem(KEYS.account, account);
  localStorage.setItem(KEYS.token, token);
}

/**
 * One-time upgrade for phones signed in before accounts were tagged: the
 * current session gets a random tag and any untagged queued writes are
 * assigned to it. Without a session, untagged writes have no known owner and
 * are dropped.
 */
export function migrateLocal() {
  const token = localStorage.getItem(KEYS.token);
  let account = currentAccount();
  if (token && !account) {
    account = 'acct_legacy_' + [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(KEYS.account, account);
  }
  for (const k of PENDING_KEYS) {
    const list = readList<Owned>(k);
    if (!list.some((x) => !x.account)) continue;
    writeList(k, token && account ? list.map((x) => (x.account ? x : { ...x, account })) : list.filter((x) => x.account));
  }
}
