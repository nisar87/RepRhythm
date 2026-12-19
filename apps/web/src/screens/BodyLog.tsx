import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { ErrorNote, NumBox, Sheet, shortDate } from '../ui.js';

interface Log { localDate: string; weightKg: number | null; waistCm: number | null }
const LB = 2.20462;
const IN = 2.54;
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Optional weight and waist log with a small trend for each (PRG-01). */
export function BodySection({ units }: { units: 'metric' | 'imperial' | null }) {
  const [items, setItems] = useState<Log[]>([]);
  const [today, setToday] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const imp = units === 'imperial';
  const load = () => api<{ today: string; items: Log[] }>('GET', '/me/body-logs').then((r) => { setItems(r.items); setToday(r.today); }).catch(() => undefined);
  useEffect(() => { void load(); }, []);

  const asc = [...items].reverse();
  const weights = asc.filter((l) => l.weightKg !== null).map((l) => ({ d: l.localDate, v: imp ? r1(l.weightKg! * LB) : r1(l.weightKg!) }));
  const waists = asc.filter((l) => l.waistCm !== null).map((l) => ({ d: l.localDate, v: imp ? r1(l.waistCm! / IN) : r1(l.waistCm!) }));
  return (
    <>
      <div className="spread" style={{ margin: '18px 0 8px' }}>
        <h2 style={{ margin: 0 }}>Body</h2>
        <button className="small" style={{ minHeight: 40 }} disabled={units === null} onClick={() => setOpen(true)}>+ Log</button>
      </div>
      {items.length === 0 ? (
        <p className="muted small" style={{ marginTop: 0 }}>Optional. Log weight or waist now and then to see the trend. Only you can see it.</p>
      ) : (
        <div className="bento2" style={{ marginTop: 0 }}>
          <Trend label="Weight" unit={imp ? 'lb' : 'kg'} pts={weights} />
          <Trend label="Waist" unit={imp ? 'in' : 'cm'} pts={waists} />
        </div>
      )}
      {open && today && <LogSheet today={today} imp={imp} last={items[0] ?? null} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); void load(); }} />}
    </>
  );
}

function Trend({ label, unit, pts }: { label: string; unit: string; pts: { d: string; v: number }[] }) {
  if (pts.length === 0) return <div className="tile white"><div className="k">{label}</div><div className="s">Not logged yet</div></div>;
  const vs = pts.map((p) => p.v);
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  const W = 120;
  const H = 30;
  const xy = vs.map((v, i) => `${vs.length === 1 ? W / 2 : (i / (vs.length - 1)) * W},${hi === lo ? H / 2 : H - ((v - lo) / (hi - lo)) * H}`).join(' ');
  const last = pts.at(-1)!;
  const change = r1(last.v - pts[0]!.v);
  return (
    <div className="tile white" aria-label={`${label} ${last.v} ${unit} on ${shortDate(last.d)}`}>
      <div className="k">{label}</div>
      <div className="v" style={{ fontSize: '1.4rem' }}>{last.v}<span style={{ fontSize: '.85rem' }}> {unit}</span></div>
      <svg viewBox={`-4 -4 ${W + 8} ${H + 8}`} width="100%" height="34" aria-hidden="true" style={{ display: 'block', margin: '4px 0' }}>
        {vs.length > 1 ? <polyline points={xy} fill="none" stroke="var(--plum)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /> : <circle cx={W / 2} cy={H / 2} r="4" fill="var(--plum)" />}
      </svg>
      <div className="s">{pts.length < 2 ? shortDate(last.d) : `${change > 0 ? '+' : ''}${change} ${unit} since ${shortDate(pts[0]!.d)}`}</div>
    </div>
  );
}

function LogSheet({ today, imp, last, onClose, onSaved }: { today: string; imp: boolean; last: Log | null; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(today);
  const [w, setW] = useState<number | null>(null);
  const [waist, setWaist] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api('PUT', `/me/body-logs/${date}`, { weightKg: w === null ? null : imp ? r2(w / LB) : w, waistCm: waist === null ? null : imp ? r2(waist * IN) : waist });
      onSaved();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet onClose={onClose} label="Log body">
      <h2 style={{ marginTop: 0 }}>Log body</h2>
      <p className="muted small" style={{ marginTop: 0 }}>Either is fine. Same time of day works best, e.g. in the morning.</p>
      <label htmlFor="bdate">Date</label><input id="bdate" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', margin: '10px 0' }}>
        <div><label htmlFor="bw">Weight</label><NumBox id="bw" value={w} onChange={setW} unit={imp ? 'lb' : 'kg'} /></div>
        <div><label htmlFor="waist">Waist</label><NumBox id="waist" value={waist} onChange={setWaist} unit={imp ? 'in' : 'cm'} /></div>
      </div>
      {last && <p className="muted small">Last: {shortDate(last.localDate)}{last.weightKg !== null ? ` · ${imp ? r1(last.weightKg * LB) + ' lb' : r1(last.weightKg) + ' kg'}` : ''}{last.waistCm !== null ? ` · waist ${imp ? r1(last.waistCm / IN) + ' in' : r1(last.waistCm) + ' cm'}` : ''}</p>}
      <p className="muted small">This doesn’t change your plan or calorie targets. Update weight in Nutrition for that.</p>
      <ErrorNote error={error} />
      <div className="row" style={{ gap: 10 }}>
        <button type="button" className="ghost" style={{ flex: 1 }} disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className="primary" style={{ flex: 2 }} disabled={busy || (w === null && waist === null)} onClick={() => void save()}>Save</button>
      </div>
    </Sheet>
  );
}
