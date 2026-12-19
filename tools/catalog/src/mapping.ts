/**
 * Deterministic mapping from Free Exercise DB (FEDB) records to canonical
 * RepRhythm `Exercise` records. Pure functions only (no I/O) so they can be
 * unit-tested; `import-fedb.ts` does the downloading and writing.
 *
 * Every heuristic here is a first pass. Records stay `imported` and
 * `demandTagsReviewed: false` until a draft/check/approve cycle.
 */
import type {
  DemandTag,
  EquipmentExpression,
  EquipmentId,
  ExerciseInput,
  Level,
  LoadType,
  MovementPattern,
  Role,
  Setting,
  Target,
} from '@reprhythm/contracts';
import { FAMILY_PREFIX, HOME_EQUIPMENT, equipmentFamily } from './families.js';
import { capitalize, shorten, splitSentences, toSnakeId } from './text.js';

export const FEDB_LICENSE = 'Unlicense (text only)';

export interface FedbRecord {
  id: string;
  name: string;
  force: 'push' | 'pull' | 'static' | null;
  level: 'beginner' | 'intermediate' | 'expert';
  mechanic: 'compound' | 'isolation' | null;
  equipment: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
  category: string;
  /** Present in the source but NEVER imported or referenced (unclear rights). */
  images?: string[];
}

/** Lowercased views of a record used by the keyword rules. */
export interface Ctx {
  rec: FedbRecord;
  /** lowercased name */
  n: string;
  /** lowercased instructions text */
  t: string;
  primary: string[];
}

export function ctxOf(rec: FedbRecord): Ctx {
  return {
    rec,
    n: rec.name.toLowerCase().replace(/\s+/g, ' ').trim(),
    t: rec.instructions.join(' ').toLowerCase().replace(/\s+/g, ' '),
    primary: rec.primaryMuscles.map((m) => m.toLowerCase()),
  };
}

export interface Notes {
  warnings: string[];
  unmapped: string[];
}

function notes(): Notes {
  return { warnings: [], unmapped: [] };
}

// ---------------------------------------------------------------------------
// Scope flags
// ---------------------------------------------------------------------------

/** Activities that are not trainable inside RepRhythm's gym/home scope (recommend reject at review). */
const OUT_OF_SCOPE =
  /swimming|aqua jogging|kickboard|rowing, on water|^skating|^bicycling$|atlas stone|keg load|log lift|yoke walk|tire flip|car deadlift|conan's wheel|circus bell|rickshaw|sandbag load|crucifix|power stairs|heavy bag|balance board|neck resistance|head harness|backward drag|forward drag with press|bear crawl sled/;

export function isOutOfScope(c: Ctx): boolean {
  return OUT_OF_SCOPE.test(c.n);
}

export function isStrongman(c: Ctx): boolean {
  return c.rec.category === 'strongman';
}

// ---------------------------------------------------------------------------
// Equipment
// ---------------------------------------------------------------------------

class ExprBuilder {
  groups: EquipmentId[][] = [];
  add(...items: EquipmentId[]): this {
    const key = [...items].sort().join('|');
    if (!this.groups.some((g) => [...g].sort().join('|') === key)) this.groups.push(items);
    return this;
  }
  has(id: EquipmentId): boolean {
    return this.groups.some((g) => g.includes(id));
  }
  remove(id: EquipmentId): this {
    this.groups = this.groups.filter((g) => !(g.length === 1 && g[0] === id));
    return this;
  }
}

type MachineRule = [RegExp, EquipmentId[][], string?];

/** FEDB 'machine' records → specific machine ids by name keyword (first match wins). */
export const MACHINE_RULES: MachineRule[] = [
  [/ab crunch/, [['ab_crunch_machine']]],
  [/bicycling, stationary|recumbent bike/, [['stationary_bike']]],
  [/fan bike/, [['stationary_bike']], 'fan_bike_approximated_as_stationary_bike'],
  [/elliptical/, [['elliptical']]],
  [/treadmill/, [['treadmill']]],
  [/rowing, stationary/, [['rowing_machine']]],
  [/stairmaster|step mill/, [['stair_climber']]],
  [/butterfly|pec deck/, [['pec_deck']]],
  [/reverse machine fly/, [['pec_deck']]],
  [/calf-machine shoulder shrug/, [['standing_calf_raise_machine']]],
  [/calf press/, [['leg_press']]],
  [/lunge sprint/, [['smith_machine']]],
  [/smith/, [['smith_machine']]],
  [/hack squat/, [['hack_squat']]],
  [/leg press/, [['leg_press']]],
  [/leg extension/, [['leg_extension']]],
  [/lying leg curl/, [['lying_leg_curl']]],
  [/seated leg curl/, [['seated_leg_curl']]],
  [/standing leg curl/, [['lying_leg_curl', 'seated_leg_curl']], 'standing_leg_curl_machine_not_in_vocabulary'],
  [/seated calf raise/, [['seated_calf_raise_machine']]],
  [/standing calf raise/, [['standing_calf_raise_machine']]],
  [/thigh abductor/, [['hip_abduction_machine']]],
  [/thigh adductor/, [['hip_adduction_machine']]],
  [/incline chest press/, [['incline_chest_press_machine']]],
  [/decline chest press/, [['chest_press_machine']], 'decline_chest_press_machine_approximated'],
  [/chest press|machine bench press/, [['chest_press_machine']]],
  [/shoulder press|shoulder \(military\) press/, [['shoulder_press_machine']]],
  [/high row/, [['seated_row_machine']], 'high_row_machine_approximated_as_seated_row_machine'],
  [/iso row|lying t-bar row/, [['chest_supported_row_machine']]],
  [/dip machine/, [['assisted_pullup_machine']], 'dip_machine_approximated_as_assisted_dip_pullup_machine'],
  [/glute ham raise/, [['back_extension_bench']], 'ghd_not_in_vocabulary_approximated_as_back_extension_bench'],
  [/reverse hyperextension/, [['back_extension_bench']], 'reverse_hyper_machine_not_in_vocabulary'],
  [/chair squat|lying machine squat/, [['hack_squat']], 'squat_machine_approximated_as_hack_squat'],
  [/leverage deadlift/, [['trap_bar']], 'leverage_deadlift_approximated_as_trap_bar'],
  [/leverage shrug/, [['smith_machine', 'trap_bar']], 'leverage_shrug_approximated'],
  [/machine preacher curl/, [['preacher_bench'], ['ez_bar', 'dumbbell']], 'biceps_curl_machine_not_in_vocabulary'],
  [/machine bicep curl/, [['cable_station']], 'biceps_curl_machine_not_in_vocabulary'],
  [/machine triceps extension/, [['cable_station']], 'triceps_machine_not_in_vocabulary'],
];

type OtherRule = [RegExp, EquipmentId[][], string?];

/** FEDB 'other' records → equipment by name keyword (first match wins); support items are added afterwards. */
export const OTHER_RULES: OtherRule[] = [
  [/ab roller/, [['ab_wheel']]],
  [/trap bar/, [['trap_bar']]],
  [/farmer/, [['dumbbell', 'kettlebell', 'trap_bar']]],
  [/sled|prowler/, [['sled']]],
  [/hyperextension|back extension/, [['back_extension_bench']]],
  [/suspended|with straps/, [['suspension_trainer']]],
  [/inverted row/, [['squat_rack', 'smith_machine', 'suspension_trainer']]],
  [/ring dip/, [['suspension_trainer']], 'gymnastic_rings_approximated_as_suspension_trainer'],
  [/rope jumping/, [['jump_rope']]],
  [/axle deadlift/, [['barbell']], 'axle_bar_approximated_as_barbell'],
  [/chain/, [['barbell']], 'chains_not_in_vocabulary'],
  [/wrist roller/, [['weight_plate']], 'wrist_roller_not_in_vocabulary'],
  [/plate|neck resistance|head harness/, [['weight_plate']]],
  [/svend/, [['weight_plate']]],
  [/weighted squat/, [['flat_bench', 'step_or_box']], 'dip_belt_not_in_vocabulary'],
  [/weighted pull ups/, [], 'dip_belt_not_in_vocabulary'],
  [/donkey calf/, [['step_or_box']]],
  [/otis/, [['weight_plate']]],
  [/battling ropes/, [], 'battle_ropes_not_in_vocabulary'],
  [/hurdle|cone/, [], 'cones_hurdles_not_in_vocabulary'],
  [/platform hamstring slides/, [['floor_mat']]],
];

/** Barbell names that usually start from a rack. */
const RACK_LIFT = /squat|lunge|good morning|military|overhead press|shoulder press|standing .*press|push press|split|step[- ]?up|shrug|calf raise|jerk|rack|zercher|press behind/;

function addSupports(c: Ctx, b: ExprBuilder, eq: string, n: Notes): void {
  const { n: name, t } = c;
  const free = ['dumbbell', 'barbell', 'e-z curl bar', 'kettlebells', 'cable', 'bands'].includes(eq);
  const bodyLike = eq === 'body only' || eq === 'other';

  if (/preacher/.test(name)) b.add('preacher_bench');
  if (/landmine|t-bar/.test(name) && !/lying t-bar/.test(name)) b.add('landmine');

  const incline = /\bincline\b/.test(name);
  const decline = /\bdecline\b/.test(name);
  let benchAdded = false;
  if ((incline || decline) && (free || /smith/.test(name))) {
    b.add('adjustable_bench');
    benchAdded = true;
    if (decline) n.warnings.push('decline_bench_approximated_as_adjustable_bench');
  } else if ((incline || decline) && bodyLike) {
    b.add('flat_bench', 'step_or_box', 'chair');
    benchAdded = true;
  }
  const benchPress = eq === 'barbell' && /bench press|board press|floor press|pin press|jm press/.test(name);
  if (!benchAdded && !benchPress) {
    const benchInName = /\bbench\b/.test(name);
    const benchInText = (free || /smith/.test(name)) && /\b(flat|incline|decline|utility|a) bench\b|\bon (the|a) bench\b|\bbench\b/.test(t);
    if (benchInName && bodyLike) {
      b.add('flat_bench', 'step_or_box', 'chair');
      benchAdded = true;
    } else if (benchInName || benchInText) {
      b.add('flat_bench', 'adjustable_bench');
      benchAdded = true;
    }
  }
  if (!benchAdded && /\bseated\b/.test(name) && (eq === 'dumbbell' || eq === 'barbell' || eq === 'e-z curl bar' || eq === 'kettlebells')) {
    b.add('flat_bench', 'adjustable_bench');
  }
  if (/\bbox\b|step-?ups?\b|\bstep up\b|platform|\bstairs?\b/.test(name) && !/step mill|stairmaster|platform hamstring|power stairs/.test(name)) {
    b.add('step_or_box');
  }
  if (/\bwall\b/.test(name)) b.add('wall');
  if (/\bchair\b/.test(name) && bodyLike) b.add('chair');
  if (/pull[- ]?ups?|chin[- ]?ups?|\bchins?\b|hanging|\bhang\b|muscle up|gironda|rope climb|london bridges|bodyweight mid row/.test(name) && eq !== 'machine') {
    if (/rope climb|london bridges/.test(name)) n.warnings.push('climbing_rope_not_in_vocabulary');
    else b.add('pullup_bar');
  }
  if (/\bdips?\b|parallel bars?/.test(name) && !/bench dip|dip machine|ring dip/.test(name) && eq !== 'machine') b.add('dip_station');
  if (/exercise ball|stability ball|swiss ball|physioball/.test(name) || eq === 'exercise ball') b.add('stability_ball');
  if (/bosu/.test(name)) {
    n.warnings.push('bosu_not_in_vocabulary');
    n.unmapped.push('equipment_keyword:bosu');
  }
  if (eq === 'barbell' && !benchPress && (RACK_LIFT.test(name) || /\b(squat|power) rack\b|\bthe rack\b|\bunrack\b/.test(t)) && !/smith/.test(name)) {
    b.add('squat_rack');
  }
}

function bandExpression(c: Ctx, b: ExprBuilder, n: Notes): void {
  const all = `${c.n} ${c.t}`;
  const mini = /monster walk|lateral band walk|clam|mini band|around (both )?(your )?(knees|ankles)/.test(all);
  if (mini) {
    b.add('mini_loop_band');
    return;
  }
  if (/\bbarbell\b|\bthe bar\b/.test(c.t) || /bench press/.test(c.n)) {
    b.add('barbell');
    if (/bench press/.test(c.n)) b.add('bench_press_station');
    n.warnings.push('band_resisted_barbell_lift');
  }
  if (/handles?/.test(c.t)) b.add('long_loop_band', 'tube_band_handles');
  else b.add('long_loop_band');
  if (/hip lift with band/.test(c.n)) {
    b.add('squat_rack', 'dumbbell');
    n.warnings.push('band_anchor_points_approximated');
    return;
  }
  if (/\bpost\b|anchor|attach|secure|column|choke the band|stationary|squat rack|\brack\b/.test(c.t)) {
    b.add('door_anchor', 'rated_anchor_point');
  }
}

export function mapEquipment(c: Ctx): { expr: EquipmentExpression; notes: Notes } {
  const n = notes();
  const b = new ExprBuilder();
  const eq = (c.rec.equipment ?? 'body only').toLowerCase();
  const name = c.n;

  switch (eq) {
    case 'body only':
      break;
    case 'dumbbell':
      b.add('dumbbell');
      break;
    case 'kettlebells':
      b.add('kettlebell');
      break;
    case 'e-z curl bar':
      b.add('ez_bar');
      break;
    case 'medicine ball':
      b.add('medicine_ball');
      break;
    case 'exercise ball':
      b.add('stability_ball');
      break;
    case 'foam roll':
      n.warnings.push('foam_roller_not_in_vocabulary');
      n.unmapped.push('equipment:foam roll');
      break;
    case 'barbell': {
      if (/trap bar|hex bar/.test(name)) b.add('trap_bar');
      else b.add('barbell');
      if (/bench press|board press|pin press|jm press/.test(name)) {
        if (/incline|decline/.test(name)) b.add('squat_rack', 'bench_press_station');
        else b.add('bench_press_station');
      }
      break;
    }
    case 'cable': {
      if (/crossover|cross over|iron cross/.test(name)) b.add('dual_cable_crossover');
      else if (/pull-?down/.test(name) && !/straight-arm|straight arm/.test(name)) b.add('lat_pulldown');
      else if (/seated .*row|elevated cable row/.test(name)) b.add('cable_station', 'seated_row_machine');
      else b.add('cable_station');
      break;
    }
    case 'machine': {
      const rule = MACHINE_RULES.find(([re]) => re.test(name));
      if (rule) {
        for (const g of rule[1]) b.add(...g);
        if (rule[2]) n.warnings.push(rule[2]);
      } else {
        b.add('cable_station');
        n.warnings.push('machine_unmapped_defaulted_to_cable_station');
        n.unmapped.push(`machine:${c.rec.name}`);
      }
      break;
    }
    case 'bands':
      bandExpression(c, b, n);
      break;
    case 'other': {
      if (/\bbands?\b/.test(name) && !/it band/.test(name)) {
        bandExpression(c, b, n);
        if (/assisted pull-?up/.test(name)) b.add('pullup_bar');
        break;
      }
      const rule = OTHER_RULES.find(([re]) => re.test(name));
      if (rule) {
        for (const g of rule[1]) b.add(...g);
        if (rule[2]) {
          n.warnings.push(rule[2]);
          n.unmapped.push(`equipment_keyword:${rule[2].replace(/_not_in_vocabulary.*|_approximated.*/, '')}`);
        }
      }
      break;
    }
    default:
      n.warnings.push(`unknown_equipment_${toSnakeId(eq)}`);
      n.unmapped.push(`equipment:${eq}`);
  }

  addSupports(c, b, eq, n);

  if (eq === 'other' && b.groups.length === 0 && !isOutOfScope(c) && !['stretching', 'plyometrics'].includes(c.rec.category) && !n.warnings.length) {
    n.warnings.push('other_equipment_unresolved_treated_as_bodyweight');
  }
  if (isOutOfScope(c)) n.warnings.push('out_of_scope_activity_recommend_reject');

  return { expr: b.groups.slice(0, 6), notes: n };
}

// ---------------------------------------------------------------------------
// Movement patterns
// ---------------------------------------------------------------------------

interface PatternRule {
  re: RegExp;
  patterns: MovementPattern[];
  /** Rule only applies when one of these FEDB primary muscles is present. */
  muscles?: string[];
  not?: RegExp;
}

const CORE = ['abdominals'];

/** Ordered keyword rules on the lowercased name. First match wins. */
export const PATTERN_RULES: PatternRule[] = [
  { re: /face pull/, patterns: ['rear_delt'] },
  { re: /pull apart|rear delt|reverse fl(y|ye)|back fly|back flye|reverse machine fly|bent over.*(lateral|raise)|low-pulley side lateral|rear lateral|sled reverse/, patterns: ['rear_delt'] },
  { re: /external rotation|internal rotation|cuban|rotator/, patterns: ['shoulder_rotation'] },
  { re: /shrug/, patterns: ['scapular'] },
  { re: /scapular|scap /, patterns: ['scapular'] },
  { re: /upright (cable )?row/, patterns: ['shoulder_raise'] },
  { re: /lateral raise|side lateral|deltoid raise|front .*raise|plate raise|lateral .*raise|front raise|crucifix/, patterns: ['shoulder_raise'], muscles: ['shoulders'] },
  { re: /pallof|anti-rotation/, patterns: ['core_anti_rotation'] },
  { re: /side bend|side plank|oblique|suitcase/, patterns: ['core_lateral'], muscles: CORE },
  { re: /russian twist|wood ?chop|cable lift|twist|windmill|judo flip|rotation|plate twist|landmine 180|around the world/, patterns: ['core_rotation'], muscles: CORE },
  { re: /side bridge/, patterns: ['core_lateral'], muscles: CORE },
  { re: /spell caster|figure 8|pirate|pass between|wipers|halo/, patterns: ['core_rotation'], muscles: CORE },
  { re: /heel touch|elbow to knee|cocoon|butt up|pull[- ]in|bottoms up|flutter|leg lift|air bike|bent knee hip raise|jackknife/, patterns: ['core_flexion'], muscles: CORE },
  { re: /incline shoulder raise/, patterns: ['scapular'] },
  { re: /bent press/, patterns: ['vertical_push'] },
  { re: /rack delivery/, patterns: ['hinge'] },
  { re: /pin press|board press/, patterns: ['horizontal_push', 'elbow_extension'] },
  { re: /plank|ab roller|rollout|roll ?out|fallout|dead bug|hollow|body saw|ab wheel/, patterns: ['core_anti_extension'] },
  { re: /hanging|parallel bars|leg raise|knee raise|leg lift|toes to bar|otis/, patterns: ['core_flexion'], muscles: CORE },
  { re: /calf|calves|heel raise|tibialis|toe raise/, patterns: ['calf_raise'] },
  { re: /monster walk|abduct|clam|fire hydrant|lateral band walk|hip circles/, patterns: ['hip_abduction'] },
  { re: /adduct|groin|copenhagen/, patterns: ['hip_adduction'] },
  { re: /leg extension/, patterns: ['knee_extension'] },
  { re: /leg curl|hamstring curl|glute ham raise|nordic|hamstring slide|ham raise/, patterns: ['knee_flexion'] },
  { re: /hip flexion/, patterns: ['core_flexion'] },
  {
    re: /extension|pushdown|push-down|press-down|kickback|skull ?crusher|french press|jm press|tate press|tricep|chain handle/,
    patterns: ['elbow_extension'],
    muscles: ['triceps'],
    not: /close-grip.*(bench|press)|dip|push-?up/,
  },
  { re: /close-grip.*(bench|press)|close grip.*press/, patterns: ['horizontal_push', 'elbow_extension'], muscles: ['triceps'] },
  { re: /dip|push-?up/, patterns: ['elbow_extension', 'horizontal_push'], muscles: ['triceps'] },
  { re: /curl|chin[- ]?up/, patterns: ['elbow_flexion'], muscles: ['biceps'], not: /pull[- ]?ups?|pulldown/ },
  { re: /curl|wrist|roller|pinch|grip|squeeze/, patterns: ['elbow_flexion'], muscles: ['forearms'] },
  { re: /good morning/, patterns: ['hinge'] },
  {
    re: /hip thrust|glute bridge|hip lift|butt lift|bridge|hip extension|glute kickback|donkey kick|kickback|reverse hyper|pull through|hip raise|pelvic tilt|hyperextension|back extension|superman|bird dog/,
    patterns: ['hip_extension'],
    muscles: ['glutes', 'hamstrings', 'lower back', 'quadriceps'],
  },
  { re: /clean and (jerk|press)|clean & jerk|clean and push/, patterns: ['hinge', 'vertical_push'] },
  { re: /thruster/, patterns: ['squat', 'vertical_push'] },
  { re: /jerk|push press/, patterns: ['vertical_push'] },
  { re: /deadlift|romanian|stiff[- ]leg|\bswings?\b|rack pull|clean|snatch|high pull|atlas|keg|sandbag|tire flip/, patterns: ['hinge'], not: /sledgehammer/ },
  { re: /step-?up|step up|power stairs/, patterns: ['step_up'] },
  { re: /lunge|split squat|bulgarian|split jump|scissors? jump|stride jump/, patterns: ['lunge'] },
  { re: /squat|leg press|hack|pistol|sissy|wall sit|box jump|tuck jump|frog/, patterns: ['squat'] },
  { re: /muscle up/, patterns: ['vertical_pull', 'vertical_push'] },
  { re: /pull[- ]?ups?|chin[- ]?ups?|\bchins?\b|pull-?down|rope climb|gironda|pullover/, patterns: ['vertical_pull'] },
  { re: /\brows?\b|rowing|t-bar|seal row|renegade/, patterns: ['horizontal_pull'] },
  { re: /\bfly\b|\bflyes?\b|crossover|cross over|pec deck|butterfly|iron cross|svend/, patterns: ['horizontal_push'] },
  { re: /bench press|chest press|push[- ]?ups?|floor press|press-?ups?|board press|\bdips?\b|drop push/, patterns: ['horizontal_push'] },
  { re: /shoulder press|military|overhead press|arnold|handstand|pike|landmine press|press behind|bradford|z press|log lift|circus bell/, patterns: ['vertical_push'] },
  { re: /press/, patterns: ['horizontal_push'], muscles: ['chest'] },
  { re: /press/, patterns: ['vertical_push'], muscles: ['shoulders'] },
  { re: /crunch|sit[- ]?ups?|v-up|jackknife|toe touch|knee tuck|flutter|scissor|bicycle|ab crunch|tuck|knee to chest|mountain climber/, patterns: ['core_flexion'], muscles: CORE },
  { re: /sled push|sled drag|prowler|drag|sprint|battling ropes|sledgehammer/, patterns: ['conditioning'] },
  { re: /carry|farmer|yoke|walk|rickshaw|crawl/, patterns: ['carry'] },
];

/** Fallback when no keyword rule matches: first FEDB primary muscle + force + mechanic. */
export function patternFromMuscle(c: Ctx): MovementPattern {
  const m = c.primary[0] ?? '';
  const { force, mechanic } = c.rec;
  switch (m) {
    case 'quadriceps':
      return mechanic === 'isolation' ? 'knee_extension' : 'squat';
    case 'hamstrings':
      return mechanic === 'isolation' ? 'knee_flexion' : 'hinge';
    case 'glutes':
      return 'hip_extension';
    case 'chest':
      return 'horizontal_push';
    case 'lats':
      return 'vertical_pull';
    case 'middle back':
      return 'horizontal_pull';
    case 'shoulders':
      return force === 'push' && mechanic !== 'isolation' ? 'vertical_push' : force === 'pull' ? 'rear_delt' : 'shoulder_raise';
    case 'biceps':
    case 'forearms':
      return 'elbow_flexion';
    case 'triceps':
      return 'elbow_extension';
    case 'abdominals':
      return force === 'static' ? 'core_anti_extension' : 'core_flexion';
    case 'calves':
      return 'calf_raise';
    case 'lower back':
      return 'hip_extension';
    case 'traps':
    case 'neck':
      return 'scapular';
    case 'adductors':
      return 'hip_adduction';
    case 'abductors':
      return 'hip_abduction';
    default:
      return 'conditioning';
  }
}

export function mapPatterns(c: Ctx): { patterns: MovementPattern[]; notes: Notes } {
  const n = notes();
  const cat = c.rec.category;
  if (cat === 'stretching') return { patterns: ['mobility'], notes: n };
  if (cat === 'cardio') return { patterns: ['conditioning'], notes: n };

  let patterns: MovementPattern[] = [];
  for (const rule of PATTERN_RULES) {
    if (!rule.re.test(c.n)) continue;
    if (rule.not && rule.not.test(c.n)) continue;
    if (rule.muscles && !rule.muscles.some((m) => c.primary.includes(m))) continue;
    patterns = [...rule.patterns];
    break;
  }
  if (patterns.length === 0) {
    if (cat === 'plyometrics') patterns = ['conditioning'];
    else {
      patterns = [patternFromMuscle(c)];
      n.warnings.push('pattern_from_muscle_fallback');
    }
  }
  if (cat === 'plyometrics' && !patterns.includes('conditioning')) patterns.push('conditioning');
  if (c.primary.includes('neck')) n.warnings.push('neck_training_out_of_scope');
  return { patterns: [...new Set(patterns)].slice(0, 3), notes: n };
}

// ---------------------------------------------------------------------------
// Targets
// ---------------------------------------------------------------------------

function shoulderTarget(c: Ctx, patterns: MovementPattern[], primary: boolean): Target {
  if (patterns.includes('rear_delt') || patterns.includes('shoulder_rotation')) return 'rear_delts';
  if (patterns.includes('shoulder_raise')) return /front/.test(c.n) ? 'front_delts' : 'side_delts';
  if (patterns.includes('horizontal_pull') || patterns.includes('vertical_pull')) return 'rear_delts';
  if (!primary && patterns.includes('scapular')) return 'side_delts';
  return 'front_delts';
}

export function mapMuscle(m: string, c: Ctx, patterns: MovementPattern[], primary: boolean, n: Notes): Target[] {
  switch (m.toLowerCase()) {
    case 'abdominals':
      if (patterns.includes('core_rotation') || patterns.includes('core_lateral') || /oblique|twist|side bend|russian|chop/.test(c.n)) {
        return ['obliques', 'abs'];
      }
      return ['abs'];
    case 'shoulders':
      return [shoulderTarget(c, patterns, primary)];
    case 'middle back':
      return ['upper_back'];
    case 'lower back':
      return ['lower_back'];
    case 'quadriceps':
      return ['quads'];
    case 'abductors':
      return ['glute_med'];
    case 'neck':
      n.unmapped.push('muscle:neck');
      return ['traps'];
    case 'hamstrings':
    case 'adductors':
    case 'calves':
    case 'glutes':
    case 'chest':
    case 'lats':
    case 'traps':
    case 'biceps':
    case 'triceps':
    case 'forearms':
      return [m.toLowerCase() as Target];
    default:
      n.unmapped.push(`muscle:${m}`);
      return [];
  }
}

export function mapTargets(c: Ctx, patterns: MovementPattern[]): { primaryTargets: Target[]; secondaryTargets: Target[]; notes: Notes } {
  const n = notes();
  const prim: Target[] = [];
  const sec: Target[] = [];
  for (const m of c.rec.primaryMuscles) prim.push(...mapMuscle(m, c, patterns, true, n));
  for (const m of c.rec.secondaryMuscles) sec.push(...mapMuscle(m, c, patterns, false, n));
  if (patterns.includes('vertical_push') && prim.includes('front_delts')) sec.push('side_delts', 'triceps');
  if (c.rec.category === 'cardio') {
    sec.unshift(...prim);
    prim.length = 0;
    prim.push('cardio');
  }
  if (prim.length === 0) {
    prim.push('full_body');
    n.warnings.push('no_primary_target_mapped');
  }
  const primaryTargets = [...new Set(prim)].slice(0, 4);
  const secondaryTargets = [...new Set(sec)].filter((t) => !primaryTargets.includes(t)).slice(0, 6);
  return { primaryTargets, secondaryTargets, notes: n };
}

// ---------------------------------------------------------------------------
// Level, laterality, mode, load
// ---------------------------------------------------------------------------

export function mapLevel(level: FedbRecord['level']): Level {
  return level === 'expert' ? 'advanced' : level;
}

const UNILATERAL_NAME = /one[- ]arm|one[- ]leg(ged)?|single[- ]arm|single[- ]leg|one[- ]handed|unilateral|\bone arm\b|single-?leg|one-legged|pistol|kneeling single-arm/;
const SPLIT_STANCE = /lunge|split squat|bulgarian|step-?ups?\b|step up/;

export function mapLaterality(c: Ctx): { laterality: 'bilateral' | 'unilateral' | 'alternating'; perSide: boolean } {
  if (/alternat/.test(c.n)) return { laterality: 'alternating', perSide: false };
  if (UNILATERAL_NAME.test(c.n)) return { laterality: 'unilateral', perSide: true };
  if (/walking lunge|lunge sprint/.test(c.n)) return { laterality: 'alternating', perSide: false };
  if (SPLIT_STANCE.test(c.n)) {
    if (/\balternat(e|ing)\b/.test(c.t)) return { laterality: 'alternating', perSide: false };
    return { laterality: 'unilateral', perSide: true };
  }
  if (/switch (sides|legs|arms)|repeat (with|for|on) the (other|opposite) (side|leg|arm)|then (switch|repeat)|other side/.test(c.t)) {
    return { laterality: 'unilateral', perSide: true };
  }
  return { laterality: 'bilateral', perSide: false };
}

export function mapMode(c: Ctx, patterns: MovementPattern[]): 'reps' | 'timed' {
  const cat = c.rec.category;
  if (cat === 'stretching' || cat === 'cardio') return 'timed';
  if (patterns.includes('carry')) return 'timed';
  if (/plank|\bhold\b|\bhang\b|wall sit|isometric|sprint|drag|battling ropes|rope jumping|skip/.test(c.n)) return 'timed';
  if (c.rec.force === 'static' && !/raise|curl|press|row/.test(c.n)) return 'timed';
  return 'reps';
}

const LOAD_PRIORITY: Array<[EquipmentId, LoadType, number]> = [
  ['barbell', 'external_kg', 2.5],
  ['trap_bar', 'external_kg', 2.5],
  ['ez_bar', 'external_kg', 2.5],
  ['smith_machine', 'external_kg', 2.5],
  ['dumbbell', 'external_kg', 2],
  ['kettlebell', 'external_kg', 4],
  ['assisted_pullup_machine', 'machine_kg', 5],
  ['leg_press', 'machine_kg', 10],
  ['hack_squat', 'machine_kg', 5],
  ['leg_extension', 'machine_kg', 5],
  ['lying_leg_curl', 'machine_kg', 5],
  ['seated_leg_curl', 'machine_kg', 5],
  ['hip_thrust_machine', 'machine_kg', 5],
  ['hip_abduction_machine', 'machine_kg', 5],
  ['hip_adduction_machine', 'machine_kg', 5],
  ['glute_kickback_machine', 'machine_kg', 5],
  ['standing_calf_raise_machine', 'machine_kg', 5],
  ['seated_calf_raise_machine', 'machine_kg', 5],
  ['chest_press_machine', 'machine_kg', 5],
  ['incline_chest_press_machine', 'machine_kg', 5],
  ['pec_deck', 'machine_kg', 5],
  ['shoulder_press_machine', 'machine_kg', 5],
  ['lateral_raise_machine', 'machine_kg', 2.5],
  ['seated_row_machine', 'machine_kg', 5],
  ['chest_supported_row_machine', 'machine_kg', 5],
  ['ab_crunch_machine', 'machine_kg', 5],
  ['lat_pulldown', 'machine_kg', 5],
  ['dual_cable_crossover', 'machine_kg', 2.5],
  ['cable_station', 'machine_kg', 2.5],
  ['sled', 'external_kg', 5],
  ['medicine_ball', 'external_kg', 1],
  ['weight_plate', 'external_kg', 2.5],
  ['mini_loop_band', 'band_level', 1],
  ['long_loop_band', 'band_level', 1],
  ['tube_band_handles', 'band_level', 1],
];

export function mapLoad(c: Ctx, expr: EquipmentExpression, mode: 'reps' | 'timed'): { type: LoadType; increment: number } {
  const cat = c.rec.category;
  if (cat === 'stretching') return { type: 'none', increment: 0 };
  if (cat === 'cardio') return { type: 'none', increment: 0 };
  const ids = new Set(expr.flat());
  if (/band assisted/.test(c.n)) return { type: 'assisted_kg', increment: 1 };
  if (/assisted/.test(c.n) && ids.has('assisted_pullup_machine')) return { type: 'assisted_kg', increment: 5 };
  if (/weighted (pull|dip|squat|bench dip)/.test(c.n)) return { type: 'external_kg', increment: 2.5 };
  for (const [id, type, increment] of LOAD_PRIORITY) {
    if (ids.has(id)) return { type, increment };
  }
  if (mode === 'timed' && (cat === 'plyometrics' || /sprint|hop|jump/.test(c.n))) return { type: 'none', increment: 0 };
  return { type: 'bodyweight', increment: 0 };
}

// ---------------------------------------------------------------------------
// Roles, settings
// ---------------------------------------------------------------------------

const MAIN_PATTERNS: MovementPattern[] = ['squat', 'hinge', 'lunge', 'step_up', 'hip_extension', 'horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull'];
const CORE_PATTERNS: MovementPattern[] = ['core_anti_extension', 'core_flexion', 'core_rotation', 'core_anti_rotation', 'core_lateral'];
const ANCHOR_PATTERNS: MovementPattern[] = ['squat', 'hinge', 'horizontal_push', 'vertical_push', 'hip_extension', 'horizontal_pull'];
const ANCHOR_EQUIPMENT: EquipmentId[] = ['barbell', 'trap_bar', 'smith_machine', 'leg_press', 'hack_squat', 'hip_thrust_machine'];
const LOW_IMPACT_CARDIO = /walking|bicycling, stationary|recumbent|elliptical|rowing, stationary|stairmaster|step mill|jogging, treadmill/;

export function mapRoles(
  c: Ctx,
  patterns: MovementPattern[],
  expr: EquipmentExpression,
  laterality: string,
): { roles: Role[]; mobility: boolean; notes: Notes } {
  const n = notes();
  const cat = c.rec.category;
  if (cat === 'stretching') return { roles: ['warmup'], mobility: true, notes: n };
  if (cat === 'cardio') return { roles: LOW_IMPACT_CARDIO.test(c.n) ? ['conditioning', 'warmup'] : ['conditioning'], mobility: false, notes: n };
  if (cat === 'plyometrics') return { roles: ['conditioning'], mobility: false, notes: n };
  if (cat === 'strongman') {
    n.warnings.push('strongman_event');
    return { roles: ['conditioning'], mobility: false, notes: n };
  }
  if (cat === 'olympic weightlifting') {
    n.warnings.push('technical_olympic_lift');
    return { roles: ['primary'], mobility: false, notes: n };
  }
  const main = patterns[0]!;
  if (main === 'conditioning') return { roles: ['conditioning'], mobility: false, notes: n };
  if (main === 'carry') return { roles: ['secondary', 'conditioning'], mobility: false, notes: n };
  if (CORE_PATTERNS.includes(main)) {
    return { roles: c.rec.mechanic === 'compound' ? ['secondary', 'accessory'] : ['accessory'], mobility: false, notes: n };
  }
  if (main === 'shoulder_rotation') return { roles: ['accessory', 'warmup'], mobility: false, notes: n };
  if (!MAIN_PATTERNS.includes(main) || c.rec.mechanic === 'isolation') {
    return { roles: ['secondary', 'accessory'], mobility: false, notes: n };
  }
  const ids = new Set(expr.flat());
  const anchor =
    ANCHOR_PATTERNS.includes(main) &&
    laterality === 'bilateral' &&
    ANCHOR_EQUIPMENT.some((id) => ids.has(id)) &&
    !/band|chain|speed|pause|board|pin press|partial|jump/.test(c.n);
  return { roles: anchor ? ['anchor', 'primary'] : ['primary', 'secondary'], mobility: false, notes: n };
}

export function mapSettings(c: Ctx, expr: EquipmentExpression, warnings: readonly string[] = []): Setting[] {
  if (isOutOfScope(c)) return ['gym'];
  // Needs equipment the vocabulary cannot express: never advertise it as a no-equipment home exercise.
  if (expr.length === 0 && warnings.some((w) => /not_in_vocabulary|unresolved/.test(w))) return ['gym'];
  const homeOk = expr.every((g) => g.some((id) => HOME_EQUIPMENT.has(id)));
  return homeOk ? ['gym', 'home'] : ['gym'];
}

// ---------------------------------------------------------------------------
// Demand tags (conservative: tag when in doubt; demandTagsReviewed=false)
// ---------------------------------------------------------------------------

export function mapDemandTags(c: Ctx, patterns: MovementPattern[], expr: EquipmentExpression, load: LoadType): DemandTag[] {
  const tags = new Set<DemandTag>();
  const { n: name, t } = c;
  const ids = new Set(expr.flat());
  const cat = c.rec.category;
  const loaded = load === 'external_kg' || load === 'machine_kg';
  const barbellish = ids.has('barbell') || ids.has('trap_bar') || ids.has('smith_machine');

  // Impact
  if (/jump|hop|leap|bound|skip|burpee|depth|plyo|skater|jumping/.test(name) || (cat === 'plyometrics' && !/throw|toss|slam|push|sledgehammer|heavy bag/.test(name))) {
    tags.add('jumping');
    tags.add('high_impact');
    tags.add('noisy');
  }
  if (/sprint|running|jogging|rope jumping|shuffle|cone|hurdle|power stairs/.test(name)) tags.add('high_impact');
  if (/slam|sledgehammer|throw|toss|drop push|tire flip|battling ropes|atlas|keg|heavy bag/.test(name)) tags.add('noisy');

  // Positions
  const proneText = /lie (face )?down on (your|the) (stomach|front)|face down|prone|on your stomach|lie on your (stomach|front)|lying face down/;
  const supineText = /lie (down )?(flat )?on (your|the) back|on your back|supine|lie (down )?(back )?on (a|the) (flat |incline |decline )?bench|lie back|lie flat|lie down|lay down|lying on your back|lay on your back/;
  if (proneText.test(t) || /prone|lying leg curl|lying t-bar|superman|face down/.test(name)) tags.add('lying_prone');
  else if (/^lying|\blying\b/.test(name) && /leg curl|rear delt|row|hamstring/.test(name)) tags.add('lying_prone');
  else if (supineText.test(t) || /bench press|floor press|skull|pullover|\bfly|flye|crunch|sit-?up|glute bridge|hip lift|hip raise|dead bug|leg raise(?!.*hanging)|on-your-back|lying/.test(name)) {
    if (!/hanging|parallel bar|standing|seated|cable crunch|kneeling|rope crunch|smith machine hip raise/.test(name) || /lying/.test(name)) tags.add('lying_supine');
  }
  if (/kneel|on (your )?(hands and )?knees|all fours|quadruped|bird dog|donkey kick|fire hydrant|tall kneel|half-kneel/.test(`${name} ${t}`)) tags.add('kneeling');
  const floorBased =
    (tags.has('lying_supine') || tags.has('lying_prone') || tags.has('kneeling')) &&
    /floor|ground|\bmat\b/.test(t) &&
    !ids.has('lying_leg_curl') &&
    !ids.has('chest_supported_row_machine');
  if (floorBased || /push[- ]?up|plank|burpee|mountain climber|crawl|sit-?up|get-?up|floor press|bridge/.test(name)) tags.add('floor_transition');
  if (/decline|handstand|inverted(?! row)|upside down|pike|feet elevated|jackknife|downward dog|hang upside/.test(name)) tags.add('head_below_heart');

  // Loading
  const overheadLoaded = patterns.includes('vertical_push') || /overhead|snatch|jerk|press behind|bradford|log lift|circus bell|sled overhead|windmill/.test(name);
  if (overheadLoaded && (loaded || load === 'band_level') && !/pulldown|pull-?down|lat |straight-arm|cable curl|overhead cable curl|overhead lat|stretch/.test(name)) {
    tags.add('overhead_loading');
  }
  if (/handstand/.test(name)) tags.add('overhead_loading');

  const axialLift = /squat|deadlift|good morning|lunge|split|step-?up|military|standing.*press|overhead press|shoulder press|push press|jerk|clean|snatch|shrug|calf raise|rack pull|zercher|yoke|farmer|carry|atlas|keg|log|thruster|power stairs/;
  if ((barbellish || ids.has('hack_squat') || ids.has('standing_calf_raise_machine') || isStrongman(c)) && axialLift.test(name) && !/seated|lying|bench|hip raise|smith machine hip/.test(name)) {
    tags.add('spinal_axial_loading');
  }
  if (/farmer|yoke|weighted squat|carry/.test(name) && loaded) tags.add('spinal_axial_loading');

  const heavyMain = /squat|deadlift|good morning|bench press|floor press|military|overhead press|shoulder press|push press|jerk|clean|snatch|rack pull|zercher|row|hip thrust|thruster|lunge|leg press|hack/;
  if (
    ((barbellish || ids.has('leg_press') || ids.has('hack_squat')) && heavyMain.test(name) && !/jump|speed/.test(name)) ||
    isStrongman(c) ||
    cat === 'powerlifting' ||
    cat === 'olympic weightlifting'
  ) {
    if (!/stretch|smr/.test(name)) {
      tags.add('heavy_bracing');
      tags.add('breath_hold_risk');
    }
  }

  // Joint range
  if (patterns.includes('squat') || patterns.includes('lunge') || /pistol|sissy|deep|leg press|hack|calf press on the leg press/.test(name)) {
    if (!/calf press/.test(name) && cat !== 'stretching') tags.add('deep_knee_flexion');
  }
  if (patterns.includes('squat') || /leg press|knee tuck|knees to chest|jackknife|v-up|deadlift(?!.*(romanian|stiff))|sumo|tuck jump|pike/.test(name)) {
    if (cat !== 'stretching' && !/romanian|stiff|calf press/.test(name)) tags.add('deep_hip_flexion');
  }
  if (/push[- ]?up|press-?up|plank(?!.*forearm)|handstand|mountain climber|bear crawl|burpee|front squat|clean|wrist curl|reverse wrist|wheelbarrow|crab|drop push|bench dip|snatch|zercher/.test(name) && !/elbow/.test(t.slice(0, 120))) {
    tags.add('wrist_extension_load');
  }
  if (/deadlift|farmer|carry|\bhang|hanging|pull[- ]?ups?|chin[- ]?ups?|\bchins?\b|rope climb|wrist roller|pinch|shrug|swing|clean|snatch|gripper|grip strength|muscle up|rack pull|yoke|atlas|keg|log lift|towel|plate pinch|hand squeeze|gironda|sled drag|tire flip/.test(name)) {
    tags.add('grip_intensive');
  }
  if (
    /single[- ]leg|one[- ]leg|one-legged|pistol|bosu|balance|stability ball|exercise ball|stand on one|lunge|split squat|bulgarian|step-?ups?|skater|lateral hop|overhead squat|turkish|windmill|single leg/.test(name) ||
    ids.has('stability_ball') ||
    ids.has('suspension_trainer')
  ) {
    tags.add('balance_demanding');
  }
  if (/walking lunge|lunge sprint|sprint|sled|prowler|carry|farmer|walk(?!.*treadmill)|crawl|cone|hurdle|broad jump|bound|shuffle|drag|battling|tire flip|skating|rickshaw|yoke|swimming|rope jumping|stride|leap|monster walk/.test(name)) {
    tags.add('needs_space');
  }
  return [...tags].slice(0, 12);
}

// ---------------------------------------------------------------------------
// Family / similarity
// ---------------------------------------------------------------------------

type FamilyRule = [RegExp, string, string[]?];

/** Ordered name rules → familyId. Optional muscle guard (FEDB primary muscles). */
export const FAMILY_RULES: FamilyRule[] = [
  [/smr/, 'self_myofascial_release'],
  [/stretch/, 'stretch'],
  [/front squat/, 'front_squat'],
  [/overhead squat/, 'overhead_squat'],
  [/hack squat/, 'hack_squat'],
  [/calf press|calf raise|calves|donkey calf/, 'calf_raise'],
  [/leg press/, 'leg_press'],
  [/goblet/, 'goblet_squat'],
  [/pistol/, 'pistol_squat'],
  [/box squat/, 'box_squat'],
  [/split squat|bulgarian/, 'split_squat'],
  [/jump squat|squat jump/, 'jump_squat'],
  [/sissy/, 'sissy_squat'],
  [/zercher/, 'zercher_squat'],
  [/wall sit/, 'wall_sit'],
  [/thruster/, 'thruster'],
  [/squat/, 'squat'],
  [/romanian|stiff[- ]leg|\brdl\b/, 'romanian_deadlift'],
  [/sumo deadlift/, 'sumo_deadlift'],
  [/trap bar deadlift/, 'trap_bar_deadlift'],
  [/deadlift|rack pull/, 'deadlift'],
  [/good morning/, 'good_morning'],
  [/swing/, 'kettlebell_swing'],
  [/snatch/, 'snatch'],
  [/clean/, 'clean'],
  [/jerk|push press/, 'push_press'],
  [/hip thrust/, 'hip_thrust'],
  [/glute bridge|hip lift|butt lift|bridge|hip raise/, 'glute_bridge', ['glutes', 'hamstrings', 'lower back', 'quadriceps']],
  [/kickback|donkey kick/, 'glute_kickback', ['glutes', 'hamstrings']],
  [/reverse hyper/, 'reverse_hyperextension'],
  [/hyperextension|back extension|superman/, 'back_extension'],
  [/pull through/, 'pull_through'],
  [/step-?up|step up/, 'step_up'],
  [/lunge/, 'lunge'],
  [/leg extension/, 'leg_extension'],
  [/glute ham|nordic/, 'nordic_curl'],
  [/leg curl|hamstring curl/, 'leg_curl'],
  [/abduct|monster walk/, 'hip_abduction'],
  [/adduct/, 'hip_adduction'],
  [/close-grip.*(bench|press)/, 'close_grip_bench_press'],
  [/incline.*press/, 'incline_press', ['chest']],
  [/decline.*press/, 'decline_press', ['chest']],
  [/bench press|chest press|floor press|board press/, 'bench_press'],
  [/push[- ]?up|press-?up/, 'push_up'],
  [/\bdips?\b/, 'dip'],
  [/\bfly\b|flyes?\b|crossover|cross over|pec deck|butterfly|iron cross/, 'chest_fly', ['chest']],
  [/face pull/, 'face_pull'],
  [/pull apart/, 'band_pull_apart'],
  [/rear delt|reverse fl|back fly|bent over.*(lateral|raise)|side lateral|rear lateral|reverse machine/, 'rear_delt_fly', ['shoulders']],
  [/arnold/, 'arnold_press'],
  [/handstand/, 'handstand_push_up'],
  [/landmine/, 'landmine_press', ['shoulders', 'chest']],
  [/lateral raise|side lateral|deltoid raise|lateral .*raise/, 'lateral_raise'],
  [/front .*raise|front raise|plate raise/, 'front_raise'],
  [/upright/, 'upright_row'],
  [/external rotation/, 'shoulder_external_rotation'],
  [/internal rotation/, 'shoulder_internal_rotation'],
  [/shrug/, 'shrug'],
  [/press/, 'overhead_press', ['shoulders']],
  [/chin[- ]?up|\bchins?\b/, 'chin_up'],
  [/pull[- ]?ups?|muscle up/, 'pull_up'],
  [/straight-arm|straight arm/, 'straight_arm_pulldown'],
  [/pull-?down/, 'lat_pulldown'],
  [/pullover/, 'pullover'],
  [/inverted row|suspended row|mid row/, 'inverted_row'],
  [/t-bar/, 't_bar_row'],
  [/seated.*row|cable row/, 'seated_row'],
  [/one[- ]arm.*row|single[- ]arm.*row/, 'one_arm_row'],
  [/bent over.*row|bent-over/, 'bent_over_row'],
  [/\brows?\b/, 'row'],
  [/preacher/, 'preacher_curl'],
  [/hammer/, 'hammer_curl'],
  [/concentration/, 'concentration_curl'],
  [/wrist/, 'wrist_curl'],
  [/reverse.*curl/, 'reverse_curl'],
  [/curl/, 'biceps_curl', ['biceps']],
  [/skull ?crusher|lying.*extension|french press|jm press|tate press/, 'lying_triceps_extension', ['triceps']],
  [/pushdown|push-down/, 'triceps_pushdown'],
  [/kickback/, 'triceps_kickback', ['triceps']],
  [/extension/, 'overhead_triceps_extension', ['triceps']],
  [/side plank/, 'side_plank'],
  [/plank/, 'plank'],
  [/side bend/, 'side_bend'],
  [/pallof/, 'pallof_press'],
  [/wood ?chop|cable lift/, 'wood_chop'],
  [/russian twist|twist/, 'russian_twist'],
  [/ab roller|rollout|fallout/, 'ab_rollout'],
  [/crunch/, 'crunch'],
  [/sit-?up/, 'sit_up'],
  [/leg raise|knee raise|knee\/hip raise|leg lift/, 'leg_raise'],
  [/farmer/, 'farmers_carry'],
  [/sled/, 'sled_push_drag'],
  [/box jump/, 'box_jump'],
  [/jump|hop|leap|bound/, 'jump'],
];

const NAME_NOISE =
  /\b(barbell|dumbbells?|cable|machine|bands?|with|smith|kettlebells?|leverage|e-?z|ez|bar|one|single|arm|leg|legged|alternating|alternate|seated|standing|lying|the|a|on|and|or|of|to|in|version|exercise|ball|weighted|using|-)\b/g;

export function mapFamily(c: Ctx, patterns: MovementPattern[], primaryTargets: Target[]): { familyId: string; fallback: boolean } {
  for (const [re, fam, muscles] of FAMILY_RULES) {
    if (!re.test(c.n)) continue;
    if (muscles && !muscles.some((m) => c.primary.includes(m))) continue;
    if (fam === 'stretch' || fam === 'self_myofascial_release') return { familyId: `${primaryTargets[0] ?? 'general'}_${fam === 'stretch' ? 'stretch' : 'smr'}`, fallback: false };
    return { familyId: fam, fallback: false };
  }
  const core = toSnakeId(c.n.replace(NAME_NOISE, ' ')) || patterns[0]!;
  return { familyId: core.slice(0, 50).replace(/_+$/, '') || patterns[0]!, fallback: true };
}

export function similarityGroupFor(familyId: string, expr: EquipmentExpression): string {
  const prefix = FAMILY_PREFIX[equipmentFamily(expr)];
  if (familyId.startsWith(prefix) || /_stretch$|_smr$/.test(familyId)) return familyId.slice(0, 60);
  return `${prefix}_${familyId}`.slice(0, 60).replace(/_+$/, '');
}

// ---------------------------------------------------------------------------
// Instructions
// ---------------------------------------------------------------------------

const BOILERPLATE = /^(repeat|perform|do)\b.*(repetitions|reps|rep count|desired|recommended)|^(this|that) (will be|is) (your|the) start(ing)? position\.?$|^switch sides\.?$|^repeat\.?$/i;
const STARTING_POS = /(this|that) (will be|is) (your|the) start(ing)? position\.?/i;
const META = /^(note|tip|tips|variation|variations|caution|hint)s?\s*:/i;
const CUE_STRONG = /\b(keep|squeeze|drive|brace|maintain|control|tight|neutral|flat|straight|tuck|pause|engage|contract)\b/i;
const CUE_ACTION = /\b(lower|push|pull|raise|lift|extend|flex|press|bend|row|curl|rotate|return|bring|step|jump|stand)\b/i;
const MISTAKE = /\b(avoid|do not|don't|never|caution|be careful|make sure not|should not|shouldn't)\b/i;

const BREATH_HOLD = /hold (your|the) breath|valsalva/i;

/** Returns the cue if it fits in max chars, or can be cut cleanly at a clause boundary; otherwise null. */
export function fitCue(s: string, max: number): string | null {
  if (s.length <= max) return s;
  const head = s.slice(0, max - 1);
  const cut = Math.max(head.lastIndexOf(', '), head.lastIndexOf('; '));
  if (cut < 45) return null;
  return head.slice(0, cut).trim() + '.';
}

export function cleanCue(s: string): string {
  let t = s
    .replace(STARTING_POS, '')
    .replace(/^(tip|note|hint)s?\s*:\s*/i, '')
    .replace(/^(as|while) (you )?(breathe out|exhale|inhale|breathe in|breathing out|breathing in|exhaling|inhaling)[^,]*,\s*/i, '')
    .replace(/^(now|then|next|finally|slowly|after a (brief|second) pause|after a pause|from this position|to begin|begin by),?\s*/i, '')
    .replace(/\s*\((?:[^)]*)\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  t = capitalize(t);
  return t;
}

export function mapInstructions(rec: FedbRecord, patterns: MovementPattern[]): {
  setup: string[];
  cues: string[];
  mistakes: string[];
  notes: Notes;
} {
  const n = notes();
  const sentences = splitSentences(rec.instructions).filter((s) => !BOILERPLATE.test(s.trim()));
  const body = sentences.filter((s) => !META.test(s));
  if (body.length === 0) {
    n.warnings.push('no_instructions');
    return {
      setup: [shorten(`Set up for the ${rec.name.toLowerCase()} with the listed equipment.`, 200)],
      cues: GENERIC_CUES[patterns[0]!] ?? GENERIC_CUES.default!,
      mistakes: [],
      notes: n,
    };
  }
  // Setup = sentences before "starting position" (max 2), else first 1–2.
  let startIdx = body.findIndex((s) => STARTING_POS.test(s));
  if (startIdx < 0 || startIdx > 4) startIdx = body.length <= 3 ? 0 : Math.min(1, body.length - 1);
  const setupSrc = body.slice(0, Math.min(startIdx + 1, 2));
  const setup = setupSrc
    .map((s) => s.replace(STARTING_POS, '').trim())
    .filter((s) => s.length > 3)
    .map((s) => shorten(capitalize(s), 200));
  if (setup.length === 0) setup.push(shorten(body[0]!.replace(STARTING_POS, '').trim() || `Set up for the ${rec.name}.`, 200));

  // Everything up to the "starting position" sentence is setup; cues come from what follows.
  const rest = body.slice(Math.max(setupSrc.length, startIdx + 1));
  const strong = rest.filter((s) => CUE_STRONG.test(s) && !MISTAKE.test(s));
  const action = rest.filter((s) => CUE_ACTION.test(s) && !CUE_STRONG.test(s) && !MISTAKE.test(s));
  const picked: string[] = [];
  const other = rest.filter((s) => !strong.includes(s) && !action.includes(s) && !MISTAKE.test(s) && !META.test(s));
  const candidates = [...action.slice(0, 1), ...strong, ...action.slice(1), ...other].filter((s) => !BREATH_HOLD.test(s));
  // Prefer sentences that fit (or cut cleanly at a clause), then hard-shortened ones.
  const ordered = [...candidates.map((s) => fitCue(cleanCue(s), 120)), ...candidates.map((s) => shorten(cleanCue(s), 120))];
  for (const cue of ordered) {
    if (!cue || cue.length < 8) continue;
    if (picked.some((p) => p.toLowerCase() === cue.toLowerCase())) continue;
    if (setup.some((p) => p.toLowerCase() === cue.toLowerCase())) continue;
    picked.push(cue);
    if (picked.length === 3) break;
  }
  if (picked.length < 2) {
    n.warnings.push('cues_padded_with_generic');
    for (const g of GENERIC_CUES[patterns[0]!] ?? GENERIC_CUES.default!) {
      if (picked.length >= 2) break;
      if (!picked.includes(g)) picked.push(g);
    }
  }
  const mistakes = sentences
    .filter((s) => MISTAKE.test(s))
    .map((s) => shorten(cleanCue(s), 160))
    .slice(0, 3);
  return { setup: setup.slice(0, 4), cues: picked.slice(0, 3), mistakes, notes: n };
}

/** Generic, safe cues used only to pad records whose source text has too few usable sentences. */
export const GENERIC_CUES: Record<string, string[]> = {
  default: ['Move with control through a comfortable range.', 'Breathe steadily and keep your torso braced.'],
  mobility: ['Ease into the position and breathe slowly.', 'Stop short of pain; hold a mild stretch only.'],
  conditioning: ['Keep a steady, sustainable rhythm.', 'Ease off if your form starts to break down.'],
  squat: ['Keep your whole foot planted and knees tracking over toes.', 'Stand up by driving through the floor.'],
  hinge: ['Push your hips back while keeping your back flat.', 'Stand tall by squeezing your glutes.'],
  hip_extension: ['Squeeze your glutes to finish each rep.', 'Keep your ribs down; avoid arching your lower back.'],
  horizontal_push: ['Keep your shoulder blades set and wrists stacked.', 'Lower under control, then press smoothly.'],
  vertical_push: ['Brace your core and avoid leaning back.', 'Press straight up, finishing with arms by your ears.'],
  horizontal_pull: ['Lead with your elbows and squeeze your shoulder blades.', 'Keep your torso still; avoid jerking.'],
  vertical_pull: ['Pull your elbows down toward your ribs.', 'Lower all the way under control.'],
  calf_raise: ['Rise high onto the balls of your feet.', 'Lower slowly into a full stretch.'],
  core_flexion: ['Curl your ribs toward your pelvis.', 'Move slowly; avoid pulling on your neck.'],
  core_anti_extension: ['Keep your ribs down and glutes tight.', 'Hold a straight line from head to heels.'],
};

// ---------------------------------------------------------------------------
// Whole-record mapping
// ---------------------------------------------------------------------------

export interface MapOutcome {
  exercise: ExerciseInput;
  warnings: string[];
  unmapped: string[];
  mobility: boolean;
  outOfScope: boolean;
  familyFallback: boolean;
}

function secondsPerRepFor(c: Ctx, patterns: MovementPattern[], laterality: string, mode: 'reps' | 'timed'): number {
  if (mode === 'timed') return 3;
  let base = 3;
  if (c.rec.category === 'plyometrics') base = 2;
  else if (MAIN_PATTERNS.includes(patterns[0]!) && c.rec.mechanic === 'compound') base = 4;
  if (laterality === 'alternating') base *= 2;
  return Math.min(15, base);
}

function setupSecondsFor(c: Ctx, expr: EquipmentExpression): number {
  const ids = new Set(expr.flat());
  if (c.rec.category === 'stretching') return 5;
  if (isStrongman(c)) return 90;
  if (ids.has('squat_rack') || ids.has('bench_press_station')) return 60;
  if (ids.has('barbell') || ids.has('trap_bar') || ids.has('smith_machine')) return 45;
  if (ids.has('door_anchor') || ids.has('rated_anchor_point')) return 30;
  if ([...ids].some((id) => /machine|press|curl|extension|pulldown|pec_deck|hack|cable|crossover|treadmill|bike|elliptical|climber/.test(id))) return 30;
  if (ids.size === 0) return 10;
  return 20;
}

export const FEDB_ID_PREFIX = 'fedb_';

export function fedbId(name: string): string {
  return (FEDB_ID_PREFIX + toSnakeId(name)).slice(0, 80).replace(/_+$/, '');
}

export function mapRecord(rec: FedbRecord, sourceRevision: string): MapOutcome {
  const c = ctxOf(rec);
  const warnings: string[] = [];
  const unmapped: string[] = [];
  const take = (n: Notes) => {
    warnings.push(...n.warnings);
    unmapped.push(...n.unmapped);
  };

  const eq = mapEquipment(c);
  take(eq.notes);
  const pat = mapPatterns(c);
  take(pat.notes);
  const tgt = mapTargets(c, pat.patterns);
  take(tgt.notes);
  const lat = mapLaterality(c);
  const mode = mapMode(c, pat.patterns);
  const load = mapLoad(c, eq.expr, mode);
  const roles = mapRoles(c, pat.patterns, eq.expr, lat.laterality);
  take(roles.notes);
  const fam = mapFamily(c, pat.patterns, tgt.primaryTargets);
  const ins = mapInstructions(rec, pat.patterns);
  take(ins.notes);
  const demandTags = mapDemandTags(c, pat.patterns, eq.expr, load.type);

  if (rec.mechanic == null) warnings.push('source_mechanic_missing');
  if (rec.force == null) warnings.push('source_force_missing');

  const name = rec.name.replace(/\s+/g, ' ').trim().slice(0, 80);
  const exercise: ExerciseInput = {
    // Namespaced so imported candidates never collide with curated ids; a reviewer renames on promotion.
    id: fedbId(rec.name),
    version: 1,
    familyId: fam.familyId,
    name: name.length >= 3 ? name : `${name} exercise`,
    aliases: [],
    description: '',
    patterns: pat.patterns,
    primaryTargets: tgt.primaryTargets,
    secondaryTargets: tgt.secondaryTargets,
    equipment: eq.expr,
    settings: mapSettings(c, eq.expr, eq.notes.warnings),
    roles: roles.roles,
    level: mapLevel(rec.level),
    execution: {
      laterality: lat.laterality,
      mode,
      secondsPerRep: secondsPerRepFor(c, pat.patterns, lat.laterality, mode),
      perSide: lat.perSide,
      setupSeconds: setupSecondsFor(c, eq.expr),
    },
    load,
    demandTags,
    demandTagsReviewed: false,
    similarityGroup: similarityGroupFor(fam.familyId, eq.expr),
    substitutions: [],
    instructions: { setup: ins.setup, cues: ins.cues, mistakes: ins.mistakes },
    media: {},
    provenance: {
      source: 'free_exercise_db',
      sourceId: rec.id,
      sourceRevision,
      license: FEDB_LICENSE,
    },
    review: { status: 'imported' },
  };
  return {
    exercise,
    warnings: [...new Set(warnings)],
    unmapped: [...new Set(unmapped)],
    mobility: roles.mobility,
    outOfScope: isOutOfScope(c),
    familyFallback: fam.fallback,
  };
}
