import { useCallback, useEffect, useState } from 'react';
import { api, clearDevice, getToken, setSignedOutHandler, setToken } from './api.js';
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

  const loadMe = useCallback(async () => {
    if (!getToken()) {
      setMe(null);
      setLoading(false);
      return;
    }
    try {
      setMe(await api<Me>('GET', '/me'));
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
        onEntered={async (token) => {
          setToken(token);
          setLoading(true);
          await loadMe();
        }}
      />
    );
  }
  if (me.needsName) return <NameStep onDone={(preferredName) => setMe({ ...me, preferredName, needsName: false })} />;
  if (me.needsOnboarding) return <Onboarding name={me.preferredName ?? ''} onDone={() => setMe({ ...me, needsOnboarding: false })} />;

  const signOut = async () => {
    await unsubscribeThisDevice();
    await api('POST', '/me/sign-out').catch(() => undefined);
    clearDevice();
    setMe(null);
  };

  return (
    <>
      {tab === 'today' && <TodayScreen onWorkoutChange={setInWorkout} onOpenReview={me.role !== 'user' ? () => setTab('review') : undefined} />}
      {tab === 'history' && <HistoryScreen />}
      {tab === 'nutrition' && <NutritionScreen />}
      {tab === 'review' && <ReviewScreen onBack={() => setTab('settings')} />}
      {tab === 'settings' && <SettingsScreen me={me} onSignOut={signOut} onOpenReview={me.role !== 'user' ? () => setTab('review') : undefined} />}
      {!inWorkout && (
        <nav className="tabs">
          <button className={tab === 'today' ? 'on' : ''} onClick={() => setTab('today')}>Today</button>
          <button className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>History</button>
          <button className={tab === 'nutrition' ? 'on' : ''} onClick={() => setTab('nutrition')}>Nutrition</button>
          <button className={tab === 'settings' || tab === 'review' ? 'on' : ''} onClick={() => setTab('settings')}>Settings</button>
        </nav>
      )}
    </>
  );
}
