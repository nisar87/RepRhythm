import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { ErrorNote, shortDate } from '../ui.js';

interface Item { id: string; localDate: string; status: string; oneTap: boolean; effort: string | null; title: string; setting: string; setCount: number; exercises: string[] }
interface Week { weekStart: string; planned: number; done: number; partial: number; skipped: number }

const STATUS: Record<string, string> = { completed: 'Done', partial: 'Partly done', skipped: 'Skipped', active: 'In progress' };

export function HistoryScreen() {
  const [items, setItems] = useState<Item[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [loaded, setLoaded] = useState(false);

  const load = async (before: string | null) => {
    try {
      const r = await api<{ items: Item[]; nextBefore: string | null }>('GET', `/me/history${before ? `?before=${before}` : ''}`);
      setItems((x) => (before ? [...x, ...r.items] : r.items));
      setNext(r.nextBefore);
    } catch (e) {
      setError(e);
    } finally {
      setLoaded(true);
    }
  };
  useEffect(() => {
    void load(null);
    api<{ weeks: Week[] }>('GET', '/me/consistency').then((r) => setWeeks(r.weeks)).catch(() => undefined);
  }, []);

  return (
    <div>
      <h1>History</h1>
      {weeks.length > 0 && (
        <div className="card">
          <b>Consistency</b>
          <div className="row" style={{ marginTop: 8, alignItems: 'flex-end', gap: 6 }}>
            {[...weeks].reverse().map((w) => {
              const pct = w.planned ? Math.min(1, (w.done + w.partial * 0.5) / w.planned) : 0;
              return (
                <div key={w.weekStart} style={{ flex: 1, textAlign: 'center' }} title={`${w.done} of ${w.planned}`}>
                  <div style={{ height: 60, background: 'var(--panel2)', borderRadius: 6, display: 'flex', alignItems: 'flex-end' }}>
                    <div style={{ height: `${pct * 100}%`, width: '100%', background: 'var(--accent)', borderRadius: 6 }} />
                  </div>
                  <div className="muted small">{w.done}/{w.planned}</div>
                </div>
              );
            })}
          </div>
          <p className="muted small" style={{ marginBottom: 0 }}>Workouts done per week, last 6 weeks.</p>
        </div>
      )}
      {loaded && items.length === 0 && <p className="muted">No workouts yet. Your first one will show up here.</p>}
      <ul className="plain">
        {items.map((i) => (
          <li key={i.id}>
            <div className="spread"><b>{i.title}</b><span className="pill">{STATUS[i.status] ?? i.status}</span></div>
            <div className="muted small">
              {shortDate(i.localDate)} · {i.setting === 'gym' ? 'Gym' : 'Home'} · {i.setCount ? `${i.setCount} sets` : i.oneTap ? 'marked done' : 'no sets logged'}
              {i.effort ? ` · felt ${i.effort.replace('_', ' ')}` : ''}
            </div>
            {i.setCount > 0 && <div className="muted small">{i.exercises.join(', ')}</div>}
          </li>
        ))}
      </ul>
      {next && <button className="full" onClick={() => void load(next)}>Load more</button>}
      <ErrorNote error={error} />
    </div>
  );
}
