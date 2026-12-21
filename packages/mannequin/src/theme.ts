export interface Theme {
  /** Near-side limbs, torso, head. */
  near: string;
  /** Far-side limbs (behind the body). */
  far: string;
  /** Background; also used for the separating halo around body parts. 'none' = transparent, no halo. */
  background: string;
  /** Load-bearing equipment: plates, dumbbells, kettlebells. */
  load: string;
  /** Darker detail on load (bar sleeve, handles). */
  loadDetail: string;
  /** Structural equipment outline (bench frame, rack, machine). */
  equipment: string;
  /** Equipment pads / surfaces. */
  equipmentFill: string;
  /** Elastic bands. */
  band: string;
  /** Mat. */
  mat: string;
  floor: string;
  /** Labels and arrow. */
  text: string;
  /** Working-muscle highlight. */
  highlight?: string;
}

export const LIGHT: Theme = {
  near: '#1e293b',
  far: '#94a3b8',
  background: '#ffffff',
  load: '#ea580c',
  loadDetail: '#7c2d12',
  equipment: '#64748b',
  equipmentFill: '#cbd5e1',
  band: '#db2777',
  mat: '#c7d2fe',
  floor: '#94a3b8',
  text: '#475569',
};

export const DARK: Theme = {
  near: '#f1f5f9',
  far: '#64748b',
  background: '#0f172a',
  load: '#fb923c',
  loadDetail: '#fed7aa',
  equipment: '#94a3b8',
  equipmentFill: '#334155',
  band: '#f472b6',
  mat: '#3730a3',
  floor: '#64748b',
  text: '#cbd5e1',
};

/**
 * Inherits the surrounding text colour. Far limbs use a translucent version.
 * No background and no halo, so parts are separated only by tone.
 */
export const CURRENT_COLOR: Theme = {
  near: 'currentColor',
  far: 'color-mix(in srgb, currentColor 40%, transparent)',
  background: 'none',
  load: '#ea580c',
  loadDetail: 'currentColor',
  equipment: 'color-mix(in srgb, currentColor 55%, transparent)',
  equipmentFill: 'color-mix(in srgb, currentColor 20%, transparent)',
  band: '#db2777',
  mat: 'color-mix(in srgb, currentColor 15%, transparent)',
  floor: 'color-mix(in srgb, currentColor 45%, transparent)',
  text: 'currentColor',
};

export type ThemeOption = 'light' | 'dark' | 'currentColor' | Partial<Theme>;

export function resolveTheme(t: ThemeOption | undefined): Theme {
  if (t === undefined || t === 'light') return LIGHT;
  if (t === 'dark') return DARK;
  if (t === 'currentColor') return CURRENT_COLOR;
  return { ...LIGHT, ...t };
}

/** RepRhythm Pro Athletic theme: navy figure, blue weights, on a light tile. Pass the tile colour as background. */
export function tileTheme(background: string): Theme {
  return {
    near: '#0A1B33',
    far: '#9FB0C8',
    background,
    load: '#1F5BFF',
    loadDetail: '#0A1B33',
    equipment: '#7D8AA0',
    equipmentFill: '#FFFFFF',
    band: '#2E8C83',
    mat: '#FFFFFF',
    floor: '#C9D2DF',
    text: '#55627A',
    highlight: '#FFC629',
  };
}
