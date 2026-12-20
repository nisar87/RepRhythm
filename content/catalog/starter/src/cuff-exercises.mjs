import { movement } from './equipment-expansion.mjs';
import { s } from './lib.mjs';

const one = { lat: 'unilateral', ps: true };
const accessory = ['accessory'];
const cuff = ['ankle_cuff'];

const movements = [
  {
    key: 'standing_hip_abduction', name: 'Standing Hip Abduction', pattern: 'hip_abduction', target: 'glute_med',
    gear: ['chair'], tags: ['balance_demanding'],
    position: 'Stand side-on to the low attachment with the cuff on the leg farther from it. Hold a stable chair for balance.',
    cues: ['Move the cuffed leg away from the anchor without leaning.', 'Slowly return while keeping your pelvis steady.'],
    a0: 'Standing side-on holding a chair, with the outside ankle cuffed and the leg close to the body.',
    a1: 'Outside leg raised to the side, with the ankle cuff still connected to the low attachment.',
  },
  {
    key: 'standing_hip_adduction', name: 'Standing Hip Adduction', pattern: 'hip_adduction', target: 'adductors',
    gear: ['chair'], tags: ['balance_demanding'],
    position: 'Stand side-on to the low attachment with the cuff on the nearer leg. Hold a stable chair for balance.',
    cues: ['Draw the cuffed leg toward and slightly across the standing leg.', 'Return in control without turning your pelvis.'],
    a0: 'Standing side-on holding a chair, with the ankle nearest the anchor cuffed and slightly out.',
    a1: 'Cuffed leg drawn in front of the standing leg toward the center.',
  },
  {
    key: 'seated_knee_extension', name: 'Seated Knee Extension', pattern: 'knee_extension', target: 'quads',
    gear: ['chair'], tags: ['deep_knee_flexion'],
    position: 'Sit on a stable chair facing away from the low attachment. Keep your thigh supported and connect the cuff above the ankle.',
    cues: ['Straighten the working knee while the thigh remains still.', 'Lower slowly and keep the chair from moving.'],
    a0: 'Sitting with both knees bent and the cuff running to a low anchor behind.',
    a1: 'Working knee extended in front of the chair with the cuff still connected.',
  },
  {
    key: 'standing_leg_curl', name: 'Standing Leg Curl', pattern: 'knee_flexion', target: 'hamstrings',
    gear: ['chair'], tags: ['balance_demanding'],
    position: 'Face the low attachment with the cuff fitted above one ankle. Hold a stable chair for balance.',
    cues: ['Bend the working knee to bring the heel back without moving the thigh.', 'Lower with control and repeat on the other side.'],
    a0: 'Standing facing the low anchor with the working leg almost straight and one hand supported.',
    a1: 'Working knee bent and heel back while the standing leg and torso stay still.',
  },
];

export const cuffExercises = movements.flatMap((variant) => ['band','cable'].filter((kind) =>
  kind !== 'cable' || variant.key !== 'standing_hip_abduction'
).map((kind) => {
  const band = kind === 'band';
  const name = (band ? 'Long-Band ' : 'Low-Cable ') + variant.name;
  const equipment = band ? ['long_loop_band', 'rated_anchor_point', ...cuff] : ['cable_station', ...cuff];
  const setup = band
    ? 'Use a compatible cuff and a rated low anchor. Check the band and both connections before loading it.'
    : 'Use a low pulley and a compatible ankle cuff. Check the clip before loading it.';
  return movement((band ? 'long_band_' : 'low_cable_') + variant.key, name, variant.key, variant.pattern, [variant.target], [...equipment,...variant.gear], kind, {
    d: variant.name+' with a cuff and a low '+(band ? 'band anchor.' : 'cable pulley.'),
    ...one, set: band ? ['home','gym'] : ['gym'], roles: accessory,
    lvl: 'beginner', tags: variant.tags, setup: [setup,variant.position],
    cues: variant.cues, a0: variant.a0, a1: variant.a1,
    subs: variant.key === 'standing_leg_curl' ? [s('seated_leg_curl','Use a seated curl machine if available.',{set:['gym']})] : [],
  });
}));
