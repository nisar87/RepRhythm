import { useCallback, useEffect, useState } from 'react';
import { api, clearDevice, flushOutbox, getToken, pendingCount, setSession, setSignedOutHandler } from './api.js';
import { adoptAccountRef, legacyAccountTag, retagPending } from './local.js';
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

export function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(!!getToken());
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
      const m = await api<Me & { accountRef?: string }>('GET', '/me');
      if (m.accountRef) adoptAccountRef(m.accountRef);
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

  if (loading) return <p className="muted">Loading…</p>;
  if (!me) {
    return (
      <EnterNumber
        onEntered={async (token, ref, number) => {
          // Queued writes from an older build carry the number-hash tag: move them to the opaque one.
          retagPending(await legacyAccountTag(number), ref);
          setSession(token, ref);
          setLoading(true);
          await loadMe();
        }}
      />
    );
  }
  if (me.needsName) return <NameStep onDone={(preferredName) => setMe({ ...me, preferredName, needsName: false })} />;
  if (me.needsOnboarding) return <Onboarding name={me.preferredName ?? ''} onDone={() => setMe({ ...me, needsOnboarding: false })} />;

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
      {tab === 'today' && <TodayScreen onWorkoutChange={setInWorkout} onOpenReview={me.role !== 'user' ? () => setTab('review') : undefined} onOpenReminders={() => { location.hash = 'reminders'; setTab('settings'); }} />}
      {tab === 'history' && <HistoryScreen />}
      {tab === 'nutrition' && <NutritionScreen />}
      {tab === 'review' && <ReviewScreen onBack={() => setTab('settings')} />}
      {tab === 'settings' && <SettingsScreen me={me} onEditingChange={setEditingSetup} onSignOut={signOut} onOpenReview={me.role !== 'user' ? () => setTab('review') : undefined} />}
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
