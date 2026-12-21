/** Picture-first equipment setup for one place (gym or home). */
import { useState } from 'react';
import { EQUIPMENT, FULL_GYM_PRESET, type EquipmentId } from '@reprhythm/contracts';
import { BandPicto, EquipPicto, GymPicto } from './Pictos.js';
import { humanize } from './ui.js';

export type BandSel = string[]; // 'light' | 'medium' | 'heavy' | 'unsure' | user's own labels
export interface PlaceKit { items: EquipmentId[]; mini: BandSel; long: BandSel }

export const STRENGTHS = ['light', 'medium', 'heavy'] as const;
const LABEL: Record<string, string> = { light: 'Light', medium: 'Medium', heavy: 'Heavy', unsure: 'Not sure' };

/** Stored band levels, lightest → heaviest. "Not sure" stores nothing. */
export function bandLevels(sel: BandSel): string[] {
  const std = STRENGTHS.filter((s) => sel.includes(s));
  const own = sel.filter((s) => s !== 'unsure' && !(STRENGTHS as readonly string[]).includes(s));
  return [...std, ...own].slice(0, 8);
}
/** Saved levels back to a selection. Nothing saved for a band you own → "Not sure". */
export function bandSel(levels: readonly string[] | undefined, owned: boolean): BandSel {
  const l = (levels ?? []).map((x) => x.trim()).filter(Boolean);
  if (l.length) return l.map((x) => ((STRENGTHS as readonly string[]).includes(x.toLowerCase()) ? x.toLowerCase() : x));
  return owned ? ['unsure'] : [];
}
export const kitPayload = (k: PlaceKit) => ({
  items: k.items,
  bandLevels: { mini: k.items.includes('mini_loop_band') ? bandLevels(k.mini) : [], long: k.items.includes('long_loop_band') || k.items.includes('tube_band_handles') ? bandLevels(k.long) : [] },
});

export const HOME_BASE: EquipmentId[] = ['bodyweight', 'floor_mat', 'wall', 'chair'];
const HOME_CARDS: { id: EquipmentId; label: string }[] = [
  { id: 'mini_loop_band', label: 'Mini loop bands' },
  { id: 'long_loop_band', label: 'Long bands' },
  { id: 'dumbbell', label: 'Dumbbells' },
  { id: 'kettlebell', label: 'Kettlebell' },
  { id: 'pullup_bar', label: 'Pull-up bar' },
  { id: 'step_or_box', label: 'Step or box' },
];
const HOME_MORE: EquipmentId[] = ['tube_band_handles', 'stability_ball', 'flat_bench', 'adjustable_bench', 'jump_rope', 'medicine_ball', 'ab_wheel', 'suspension_trainer', 'rated_anchor_point', 'ankle_cuff'];
export const HOME_OPTIONS: EquipmentId[] = [...HOME_BASE, ...HOME_CARDS.map((c) => c.id), 'door_anchor', ...HOME_MORE];

const GYM_GROUPS: { label: string; icon: EquipmentId; items: EquipmentId[] }[] = [
  { label: 'Dumbbells & benches', icon: 'dumbbell', items: ['dumbbell', 'flat_bench', 'adjustable_bench', 'kettlebell'] },
  { label: 'Barbells & racks', icon: 'barbell', items: ['barbell', 'ez_bar', 'trap_bar', 'weight_plate', 'squat_rack', 'bench_press_station', 'landmine', 'smith_machine'] },
  { label: 'Cables', icon: 'cable_station', items: ['cable_station', 'dual_cable_crossover'] },
  { label: 'Leg machines', icon: 'leg_press', items: ['leg_press', 'hack_squat', 'leg_extension', 'lying_leg_curl', 'seated_leg_curl', 'hip_thrust_machine', 'hip_abduction_machine', 'hip_adduction_machine', 'glute_kickback_machine', 'standing_calf_raise_machine', 'seated_calf_raise_machine'] },
  { label: 'Upper-body machines', icon: 'chest_press_machine', items: ['chest_press_machine', 'incline_chest_press_machine', 'pec_deck', 'shoulder_press_machine', 'lateral_raise_machine', 'lat_pulldown', 'seated_row_machine', 'chest_supported_row_machine', 'assisted_pullup_machine', 'preacher_bench'] },
  { label: 'Bars & stations', icon: 'pullup_bar', items: ['pullup_bar', 'dip_station', 'back_extension_bench', 'ab_crunch_machine', 'step_or_box'] },
  { label: 'Bands', icon: 'mini_loop_band', items: ['mini_loop_band', 'long_loop_band'] },
];

const has = (k: PlaceKit, id: EquipmentId) => k.items.includes(id);
const setHas = (items: EquipmentId[], id: EquipmentId, on: boolean) => (on ? (items.includes(id) ? items : [...items, id]) : items.filter((x) => x !== id));

export const isStandardGym = (items: readonly EquipmentId[]) => FULL_GYM_PRESET.every((id) => items.includes(id));

export function EquipmentPicker({ setting, value, onChange }: { setting: 'gym' | 'home'; value: PlaceKit; onChange: (k: PlaceKit) => void }) {
  return setting === 'gym' ? <GymPicker value={value} onChange={onChange} /> : <HomePicker value={value} onChange={onChange} />;
}

function GymPicker({ value, onChange }: { value: PlaceKit; onChange: (k: PlaceKit) => void }) {
  const standard = isStandardGym(value.items);
  const [limited, setLimited] = useState(!standard);
  const [more, setMore] = useState(false);
  return (
    <div>
      <div className="pick-grid">
        <button type="button" className={`pick ${!limited ? 'on' : ''}`} aria-pressed={!limited} onClick={() => { setLimited(false); onChange({ ...value, items: [...FULL_GYM_PRESET] }); }}>
          <GymPicto size={60} /><b>Standard gym</b><span className="small muted">Machines, cables, free weights</span>
        </button>
        <button type="button" className={`pick ${limited ? 'on' : ''}`} aria-pressed={limited} onClick={() => setLimited(true)}>
          <EquipPicto id="dumbbell" size={60} /><b>Limited equipment</b><span className="small muted">Pick what’s there</span>
        </button>
      </div>
      {limited && (
        <>
          <p className="muted small">{standard ? 'Everything is ticked. Untick what your gym doesn’t have.' : 'Ticked = your gym has it. Tap to change.'}</p>
          <div className="pick-grid three">
            {GYM_GROUPS.map((g) => {
              const n = g.items.filter((id) => has(value, id)).length;
              const on = n > 0;
              return (
                <button key={g.label} type="button" className={`pick sm ${on ? 'on' : ''}`} aria-pressed={on}
                  onClick={() => onChange({ ...value, items: g.items.reduce((acc, id) => setHas(acc, id, !on), ['bodyweight', 'floor_mat', 'wall', ...value.items.filter((x) => x !== 'bodyweight' && x !== 'floor_mat' && x !== 'wall')] as EquipmentId[]) })}>
                  <EquipPicto id={g.icon} size={40} /><span>{g.label}</span>{on && n < g.items.length && <span className="tiny muted">{n} of {g.items.length}</span>}
                </button>
              );
            })}
          </div>
          <MoreList open={more} onToggle={() => setMore(!more)} options={EQUIPMENT.filter((id) => id !== 'bodyweight')} value={value} onChange={onChange} />
        </>
      )}
    </div>
  );
}

function HomePicker({ value, onChange }: { value: PlaceKit; onChange: (k: PlaceKit) => void }) {
  const [more, setMore] = useState(false);
  const extras = value.items.filter((id) => !HOME_BASE.includes(id));
  const toggle = (id: EquipmentId) => {
    const on = !has(value, id);
    let items = setHas([...new Set([...HOME_BASE, ...value.items])], id, on);
    if (id === 'long_loop_band' && !on) items = items.filter((x) => x !== 'door_anchor');
    onChange({
      ...value,
      items,
      mini: id === 'mini_loop_band' && on && value.mini.length === 0 ? ['unsure'] : value.mini,
      long: id === 'long_loop_band' && on && value.long.length === 0 ? ['unsure'] : value.long,
    });
  };
  return (
    <div>
      <p className="muted small" style={{ marginTop: 0 }}>Floor, wall and a chair are always counted. Add anything else you have.</p>
      <div className="pick-grid">
        <button type="button" className={`pick ${extras.length === 0 ? 'on' : ''}`} aria-pressed={extras.length === 0} onClick={() => onChange({ items: [...HOME_BASE], mini: [], long: [] })}>
          <EquipPicto id="bodyweight" size={56} /><b>Just the basics</b><span className="small muted">Floor, wall, a chair</span>
        </button>
        {HOME_CARDS.map((c) => (
          <button key={c.id} type="button" className={`pick ${has(value, c.id) ? 'on' : ''}`} aria-pressed={has(value, c.id)} onClick={() => toggle(c.id)}>
            <EquipPicto id={c.id} size={56} /><b>{c.label}</b>
          </button>
        ))}
      </div>
      {has(value, 'mini_loop_band') && <Strengths kind="mini" title="Your mini loop bands" value={value.mini} onChange={(mini) => onChange({ ...value, mini })} />}
      {has(value, 'long_loop_band') && (
        <>
          <Strengths kind="long" title="Your long bands" value={value.long} onChange={(long) => onChange({ ...value, long })} />
          <div className="followup">
            <EquipPicto id="door_anchor" size={40} />
            <div><b>Door anchor?</b><div className="small muted">Lets you do band rows and pulldowns.</div></div>
            <button type="button" className={`chip ${has(value, 'door_anchor') ? 'on' : ''}`} aria-pressed={has(value, 'door_anchor')} onClick={() => onChange({ ...value, items: setHas(value.items, 'door_anchor', !has(value, 'door_anchor')) })}>{has(value, 'door_anchor') ? 'Yes' : 'No'}</button>
          </div>
        </>
      )}
      <MoreList open={more} onToggle={() => setMore(!more)} options={HOME_MORE} value={value} onChange={(k) => onChange({ ...k, items: [...new Set([...HOME_BASE, ...k.items])] })} />
    </div>
  );
}

function Strengths({ kind, title, value, onChange }: { kind: 'mini' | 'long'; title: string; value: BandSel; onChange: (v: BandSel) => void }) {
  const own = value.filter((v) => v !== 'unsure' && !(STRENGTHS as readonly string[]).includes(v));
  const opts = [...STRENGTHS, ...own, 'unsure'];
  const toggle = (s: string) => {
    if (s === 'unsure') return onChange(value.includes('unsure') ? [] : ['unsure']);
    const next = value.filter((v) => v !== 'unsure');
    onChange(next.includes(s) ? next.filter((v) => v !== s) : [...next, s]);
  };
  return (
    <div className="strengths">
      <b>{title}</b> <span className="small muted">· tick every strength you have</span>
      <div className="pick-grid four">
        {opts.map((s) => {
          const on = value.includes(s);
          const pic = s === 'unsure' ? 'unsure' : (STRENGTHS as readonly string[]).includes(s) ? (s as 'light') : 'medium';
          return (
            <label key={s} className={`pick xs ${on ? 'on' : ''}`}>
              <input type="checkbox" checked={on} onChange={() => toggle(s)} />
              <BandPicto kind={kind} strength={pic} size={40} />
              <span>{LABEL[s] ?? s}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function MoreList({ open, onToggle, options, value, onChange }: { open: boolean; onToggle: () => void; options: readonly EquipmentId[]; value: PlaceKit; onChange: (k: PlaceKit) => void }) {
  return (
    <div className="more-eq">
      <button type="button" className="ghost" aria-expanded={open} onClick={onToggle}>{open ? 'Hide full list' : 'More equipment'}</button>
      {open && (
        <div className="eq-list">
          {options.map((id) => (
            <label key={id} className="eq-row">
              <input type="checkbox" checked={has(value, id)} onChange={(e) => onChange({ ...value, items: setHas(value.items, id, e.target.checked) })} />
              <EquipPicto id={id} size={32} />
              <span>{humanize(id)}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
