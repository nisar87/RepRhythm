import { useEffect, useState } from 'react';
import type { EquipmentSetting, ProfileData, Restriction, RestrictionCode } from '@reprhythm/contracts';
import { api, prefs } from '../api.js';
import type { Me } from '../App.js';
import { ErrorNote, Sheet, humanize } from '../ui.js';
import { Onboarding, type ProfileDraft } from './Onboarding.js';

interface ProfileResponse {
  profile: ProfileData;
  revision: number;
  equipment: { gym: EquipmentSetting | null; home: EquipmentSetting | null };
  restrictions: Restriction[];
  hidden: { exerciseId: string; reason: string }[];
}

function toDraft(p: ProfileResponse): ProfileDraft {
  const bands = p.equipment.gym?.bandLevels ?? p.equipment.home?.bandLevels ?? { mini: [], long: [] };
  return {
    ageYears: p.profile.ageYears, experience: p.profile.experience, yearsTrained: p.profile.yearsTrained, goals: p.profile.goals,
    focusAreas: p.profile.focusAreas, weekdays: p.profile.weekdays, sessionMinutes: p.profile.sessionMinutes, defaultSetting: p.profile.defaultSetting,
    gym: p.equipment.gym?.items ?? null, home: p.equipment.home?.items ?? null, miniBands: bands.mini.join(', '), longBands: bands.long.join(', '),
    restrictions: p.restrictions.filter((r) => r.status === 'active' && r.code !== 'pain_injury').map((r) => r.code),
  };
}

export function SettingsScreen({ me, onSignOut }: { me: Me; onSignOut: () => void }) {
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [rest, setRest] = useState(prefs.restTimer);
  const [vibrate, setVibrate] = useState(prefs.vibrate);
  const [confirmDelete, setConfirmDelete] = useState('');
  const [showDelete, setShowDelete] = useState(false);

  const load = () => api<ProfileResponse>('GET', '/me/profile').then(setData).catch(setError);
  useEffect(() => void load(), []);

  if (editing && data) {
    return (
      <Onboarding
        name={me.preferredName ?? ''}
        initial={toDraft(data)}
        revision={data.revision}
        existing={data.restrictions.filter((r) => r.status === 'active' && r.code !== 'pain_injury').map((r) => ({ id: r.id, code: r.code as RestrictionCode }))}
        onDone={() => { setEditing(false); void load(); }}
      />
    );
  }

  const pains = data?.restrictions.filter((r) => r.status === 'active' && r.code === 'pain_injury') ?? [];
  const dislikes = data?.hidden.filter((h) => h.reason === 'dislike') ?? [];

  return (
    <div>
      <h1>Settings</h1>
      <div className="card">
        <div className="spread"><b>{me.preferredName}</b><button onClick={() => setEditing(true)} disabled={!data}>Edit my setup</button></div>
        {data && (
          <p className="muted small" style={{ marginBottom: 0 }}>
            {data.profile.weekdays.length} days a week · {data.profile.sessionMinutes} min · usually {data.profile.defaultSetting}
          </p>
        )}
      </div>

      {pains.length > 0 && (
        <div className="card">
          <b>Paused because of pain</b>
          <ul className="plain">
            {pains.map((r) => (
              <li key={r.id} className="spread">
                <span>{humanize(r.exerciseId ?? 'exercise')} <span className="muted small">and similar · since {r.startedOn}</span></span>
                <button onClick={() => api('POST', `/me/restrictions/${r.id}/resolve`, {}).then(load).catch(setError)}>It’s better</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {dislikes.length > 0 && (
        <div className="card">
          <b>Exercises you’ve hidden</b>
          <ul className="plain">
            {dislikes.map((h) => (
              <li key={h.exerciseId} className="spread">
                <span>{humanize(h.exerciseId)}</span>
                <button onClick={() => api('DELETE', `/me/hidden/${h.exerciseId}`).then(load).catch(setError)}>Show again</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        <b>Rest timer</b>
        <div className="check"><input type="checkbox" id="rt" checked={rest} onChange={(e) => { prefs.restTimer = e.target.checked; setRest(e.target.checked); }} /><label htmlFor="rt" style={{ margin: 0, color: 'inherit' }}>Start a rest timer after each set</label></div>
        <div className="check"><input type="checkbox" id="vb" checked={vibrate} onChange={(e) => { prefs.vibrate = e.target.checked; setVibrate(e.target.checked); }} /><label htmlFor="vb" style={{ margin: 0, color: 'inherit' }}>Short vibration when rest ends (no sound)</label></div>
      </div>

      {me.role === 'admin' && <People />}

      <div className="card stack">
        <button className="full" onClick={() => api('GET', '/me/export').then((d) => download(d)).catch(setError)}>Download my data</button>
        <button className="full" onClick={onSignOut}>Sign out of this phone</button>
        <button className="danger full" onClick={() => setShowDelete(true)}>Delete my account</button>
      </div>
      <ErrorNote error={error} />

      {showDelete && (
        <Sheet onClose={() => setShowDelete(false)}>
          <h2 style={{ marginTop: 0 }}>Delete everything?</h2>
          <p>This permanently deletes your profile, plans and full workout history. It can’t be undone.</p>
          <label>Type DELETE to confirm</label>
          <input value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} />
          <div style={{ marginTop: 12 }}>
            <button className="danger full" disabled={confirmDelete !== 'DELETE'} onClick={() => api('DELETE', '/me/account', { confirm: 'DELETE' }).then(() => { localStorage.clear(); location.reload(); }).catch(setError)}>Delete permanently</button>
          </div>
          <button className="ghost full" onClick={() => setShowDelete(false)}>Cancel</button>
        </Sheet>
      )}
    </div>
  );
}

function download(data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'reprhythm-export.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface Account { id: string; label: string | null; preferred_name: string | null; role: string; status: string; created_at: string; onboarded_at: string | null; last_seen: string | null }

function People() {
  const [list, setList] = useState<Account[]>([]);
  const [label, setLabel] = useState('');
  const [shown, setShown] = useState<{ who: string; number: string } | null>(null);
  const [confirmReplace, setConfirmReplace] = useState<Account | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = () => api<{ accounts: Account[] }>('GET', '/admin/accounts').then((r) => setList(r.accounts)).catch(setError);
  useEffect(() => void load(), []);

  const create = async () => {
    try {
      const r = await api<{ number: string }>('POST', '/admin/accounts', { label: label.trim(), role: 'user' });
      setShown({ who: label.trim(), number: r.number });
      setLabel('');
      void load();
    } catch (e) {
      setError(e);
    }
  };
  const replace = async (a: Account) => {
    try {
      const r = await api<{ number: string }>('POST', `/admin/accounts/${a.id}/replace-number`, {});
      setShown({ who: a.preferred_name ?? a.label ?? 'this person', number: r.number });
      setConfirmReplace(null);
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div className="card">
      <b>People</b>
      <ul className="plain">
        {list.map((a) => (
          <li key={a.id} className="spread">
            <span>{a.preferred_name ?? a.label ?? 'Unnamed'}{a.label && a.preferred_name ? <span className="muted small"> ({a.label})</span> : null}<br />
              <span className="muted small">{a.role}{a.onboarded_at ? '' : ' · not set up yet'}{a.last_seen ? ` · seen ${a.last_seen.slice(0, 10)}` : ''}</span></span>
            <button onClick={() => setConfirmReplace(a)}>New number</button>
          </li>
        ))}
      </ul>
      <label>Add a person (a label only you see)</label>
      <div className="row">
        <input value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Sara" />
        <button disabled={!label.trim()} onClick={() => void create()}>Create</button>
      </div>
      <ErrorNote error={error} />

      {confirmReplace && (
        <Sheet onClose={() => setConfirmReplace(null)}>
          <h2 style={{ marginTop: 0 }}>Replace {confirmReplace.preferred_name ?? confirmReplace.label}’s number?</h2>
          <p>Only do this after confirming it’s really them (in person or on a call you started). The old number stops working and every phone they’re signed in on is signed out. Their history is kept.</p>
          <button className="primary" onClick={() => void replace(confirmReplace)}>Replace number</button>
          <button className="ghost full" onClick={() => setConfirmReplace(null)}>Cancel</button>
        </Sheet>
      )}
      {shown && (
        <Sheet onClose={() => setShown(null)}>
          <h2 style={{ marginTop: 0 }}>Number for {shown.who}</h2>
          <p className="big" style={{ fontVariantNumeric: 'tabular-nums', letterSpacing: '.04em', textAlign: 'center' }}>{shown.number}</p>
          <p className="note">This is shown once and isn’t stored readable. Send it privately; it works like a password.</p>
          <button className="full" onClick={() => navigator.clipboard?.writeText(shown.number)}>Copy</button>
          <button className="ghost full" onClick={() => setShown(null)}>Done</button>
        </Sheet>
      )}
    </div>
  );
}
