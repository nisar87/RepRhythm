import { useCallback, useEffect, useState } from 'react';
import { api, clearDevice, dropPrefetch, flushOutbox, getToken, pendingCount, prefetchToday, setSession, setSignedOutHandler } from './api.js';
import { KEYS, adoptAccountRef, legacyAccountTag, retagPending } from './local.js';
import { unsubscribeThisDevice } from './push.js';
import { EnterNumber, NameStep } from './screens/Enter.js';
import { Onboarding } from './screens/Onboarding.js';
import { TodayScreen } from './screens/Today.js';
import { HistoryScreen } from './screens/History.js';
import { SettingsScreen } from './screens/Settings.js';
import { NutritionScreen } from './screens/Nutrition.js';
import { ReviewScreen } from './screens/Review.js';

export interface Me {
  preferredName: string | null;
  role: 'user' | 'reviewer' | 'admin';
  needsName: boolean;
  needsOnboarding: boolean;
}

type Tab = 'today' | 'history' | 'nutrition' | 'review' | 'settings';

/** The last /me answer of a fully set-up account, so a repeat launch renders at once (perf audit F2). */
function savedMe(): Me | null {
  if (!getToken()) return null;
  try {
    const m = JSON.parse(localStorage.getItem(KEYS.me) ?? 'null') as Me | null;
    return m && !m.needsName && !m.needsOnboarding ? m : null;
  } catch {
    return null;
  }
}

export function App() {
  const [me, setMe] = useState<Me | null>(savedMe);
  const [loading, setLoading] = useState(() => !!getToken() && !savedMe());
  // Today doesn't depend on /me: ask for both at once instead of one after the other. Started
  // here, before the first render, because Today's own effect runs before this component's.
  useState(() => { if (getToken()) prefetchToday(); return 0; });
  const [tab, setTab] = useState<Tab>('today');
  const [inWorkout, setInWorkout] = useState(false);
  const [editingSetup, setEditingSetup] = useState(false);

  const loadMe = useCallback(async () => {
    if (!getToken()) {
      setMe(null);
      setLoading(false);
      return;
    }
    try {
      const { accountRef, ...m } = await api<Me & { accountRef?: string }>('GET', '/me');
      if (accountRef) adoptAccountRef(accountRef);
      // Only while still signed in: a reply that lands after sign-out must not be saved.
      if (getToken()) localStorage.setItem(KEYS.me, JSON.stringify(m));
      setMe(m);
    } catch {
      // Offline with a saved session: assume set up; Today will show the error.
      setMe((m) => m ?? { preferredName: null, role: 'user', needsName: false, needsOnboarding: false });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setSignedOutHandler(() => setMe(null));
    void loadMe();
  }, [loadMe]);

  if (loading) return <main className="splash" aria-busy="true"><p className="muted" role="status">Loading…</p></main>;
  if (!me) {
    return (
      <main>
      <EnterNumber
        onEntered={async (token, ref, number) => {
          // Queued writes from an older build carry the number-hash tag: move them to the opaque one.
          retagPending(await legacyAccountTag(number), ref);
          setSession(token, ref);
          setLoading(true);
          await loadMe();
        }}
      />
      </main>
    );
  }
  if (me.needsName) return <main><NameStep onDone={(preferredName) => setMe({ ...me, preferredName, needsName: false })} /></main>;
  if (me.needsOnboarding) return <main><Onboarding name={me.preferredName ?? ''} onDone={() => { dropPrefetch(); setMe({ ...me, needsOnboarding: false }); }} /></main>;

  const signOut = async () => {
    // Send anything logged offline first; if it still can't go, say so before it is deleted.
    await flushOutbox().catch(() => 0);
    const left = pendingCount();
    if (left > 0 && !window.confirm(`${left === 1 ? 'One workout change hasn’t' : `${left} workout changes haven’t`} synced yet. Signing out now deletes ${left === 1 ? 'it' : 'them'} from this phone. Sign out anyway?`)) return;
    await unsubscribeThisDevice();
    await api('POST', '/me/sign-out').catch(() => undefined);
    clearDevice();
    setMe(null);
  };

  return (
    <>
      <main>
      {tab === 'today' && <TodayScreen onWorkoutChange={setInWorkout} onOpenReview={me.role !== 'user' ? () => setTab('review') : undefined} onOpenReminders={() => { location.hash = 'reminders'; setTab('settings'); }} />}
      {tab === 'history' && <HistoryScreen />}
      {tab === 'nutrition' && <NutritionScreen />}
      {tab === 'review' && <ReviewScreen onBack={() => setTab('settings')} />}
      {tab === 'settings' && <SettingsScreen me={me} onEditingChange={setEditingSetup} onSignOut={signOut} onOpenReview={me.role !== 'user' ? () => setTab('review') : undefined} />}
      </main>
      {!inWorkout && !(tab === 'settings' && editingSetup) && (
        <nav className="tabs" aria-label="Main">
          <button className={tab === 'today' ? 'on' : ''} aria-current={tab === 'today' ? 'page' : undefined} onClick={() => setTab('today')}>Today</button>
          <button className={tab === 'history' ? 'on' : ''} aria-current={tab === 'history' ? 'page' : undefined} onClick={() => setTab('history')}>History</button>
          <button className={tab === 'nutrition' ? 'on' : ''} aria-current={tab === 'nutrition' ? 'page' : undefined} onClick={() => setTab('nutrition')}>Nutrition</button>
          <button className={tab === 'settings' || tab === 'review' ? 'on' : ''} aria-current={tab === 'settings' || tab === 'review' ? 'page' : undefined} onClick={() => setTab('settings')}>Settings</button>
        </nav>
      )}
    </>
  );
}
