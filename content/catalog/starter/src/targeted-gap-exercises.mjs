import { movement } from './equipment-expansion.mjs';
import { s } from './lib.mjs';

const one = { lat: 'unilateral', ps: true };
const accessory = ['accessory'];
const floor = ['lying_prone','floor_transition'];
const both = ['gym','home'];
const bandCuff = ['long_loop_band','rated_anchor_point','ankle_cuff'];
const cableCuff = ['cable_station','ankle_cuff'];

export const targetedGapExercises = [
  ...[
    ['mini_band_prone_leg_curl','Mini-Band Prone Leg Curl',['mini_loop_band'],'band',both,'loop from the supporting foot to the working ankle'],
    ['long_band_prone_leg_curl','Long-Band Prone Leg Curl',bandCuff,'band',both,'cuff secured to a rated low anchor beyond the feet'],
    ['low_cable_prone_leg_curl','Low-Cable Prone Leg Curl',cableCuff,'cable',['gym'],'cuff clipped to a low pulley beyond the feet'],
  ].map(([id,name,equipment,load,set,anchor])=>movement(id,name,'prone_leg_curl','knee_flexion',['hamstrings'],equipment,load,{
    d:'Curl one heel toward the hips while lying face down.',
    ...one,set,roles:accessory,lvl:'beginner',tags:floor,
    setup:['Lie face down and set the '+anchor+'. Check the band or cable and the connection before moving.'],
    cues:['Bend the working knee without lifting your thigh or rotating the hips.','Lower under control and keep the supporting leg still.'],
    a0:'Face down with both legs long and the '+anchor+'.',
    a1:'Working knee bent as the heel moves toward the hips; the other leg stays long.',
    subs:[s('single_leg_lying_leg_curl','Machine variation when compatible equipment is available.',{set:['gym']})],
  })),
  movement('mini_band_standing_leg_curl','Mini-Band Standing Leg Curl','standing_leg_curl','knee_flexion',['hamstrings'],['mini_loop_band','chair'],'band',{
    d:'Standing single-leg curl with a mini loop supported by the standing foot.',
    ...one,roles:accessory,lvl:'beginner',tags:['balance_demanding'],
    setup:['Use a stable chair for support. Secure a light mini loop under the supporting foot and around the working ankle.'],
    cues:['Bend the working knee while the thigh stays still.','Lower slowly without releasing the anchor under the foot.'],
    a0:'Standing with chair support, mini loop pinned beneath the planted foot and around the other ankle.',
    a1:'Working heel raised behind the body, standing foot still pinning the loop.',
    subs:[s('mini_band_prone_leg_curl','Floor version with no chair.')],
  }),
  ...[
    ['long_band_side_lying_hip_abduction','Long-Band Side-Lying Hip Abduction',bandCuff,'band',both],
    ['low_cable_side_lying_hip_abduction','Low-Cable Side-Lying Hip Abduction',cableCuff,'cable',['gym']],
  ].map(([id,name,equipment,load,set])=>movement(id,name,'side_lying_hip_abduction','hip_abduction',['glute_med'],equipment,load,{
    d:'Lift the cuffed top leg against a low attachment while lying on your side.',
    ...one,set,roles:accessory,lvl:'intermediate',tags:['floor_transition'],
    setup:['Attach the cuff to a secure low anchor or compatible low pulley. Lie on your side with the cuff on the upper ankle and the pull directed toward the feet.'],
    cues:['Lift the top leg without rolling backward.','Lower slowly while keeping the bottom leg and pelvis still.'],
    a0:'Lying on one side with the cuff on the top ankle and low resistance attachment beyond the feet.',
    a1:'Top leg lifted while the bottom leg remains on the floor.',
    subs:[s('unloaded_side_lying_hip_abduction','Same position without a cuff or resistance.')],
  })),
  movement('long_band_terminal_knee_extension','Long-Band Terminal Knee Extension','terminal_knee_extension','knee_extension',['quads'],['long_loop_band','rated_anchor_point'],'band',{
    d:'Standing short-range knee extension against a band pulling the working knee forward.',
    ...one,roles:accessory,lvl:'beginner',
    setup:['Face a rated anchor near knee height. Position an intact long loop behind the working knee.'],
    cues:['Straighten the working knee with the whole foot planted.','Let the knee bend slightly again without locking or rocking the pelvis.'],
    a0:'Both feet down with the working knee slightly bent and the band behind it.',
    a1:'Working knee straight, with the band still behind the knee and both feet planted.',
    subs:[s('seated_unloaded_knee_extension','Use a chair for unloaded knee extension.')],
  }),
  movement('long_band_standing_calf_raise','Long-Band Standing Calf Raise','calf_raise','calf_raise',['calves'],['long_loop_band'],'band',{
    d:'Bilateral calf raise on level ground holding a long loop secured beneath both forefeet.',
    roles:accessory,lvl:'beginner',tags:['balance_demanding'],
    setup:['Stand on both sides of an intact long loop with the forefeet firmly pinning it. Hold the loop close to the shoulders.'],
    cues:['Lift the heels slowly without shifting the feet on the band.','Lower the heels under control before the next repetition.'],
    a0:'Standing on a long loop with heels down and the band held at the shoulders.',
    a1:'Heels lifted with the band still pinned beneath the forefeet.',
    subs:[s('bodyweight_calf_raise','Same standing calf raise without a band.')],
  }),
  ...[
    ['band_dead_bug_heel_tap','Long-Band Dead Bug Heel Tap',['long_loop_band','rated_anchor_point'],'band',both],
    ['cable_dead_bug_heel_tap','Low-Cable Dead Bug Heel Tap',['cable_station'],'cable',['gym']],
  ].map(([id,name,equipment,load,set])=>movement(id,name,'dead_bug','core_anti_extension',['abs'],equipment,load,{
    d:'Bend the moving knee as the heel reaches the floor while holding resistance above the chest.',
    ...one,set,roles:accessory,lvl:'beginner',tags:['floor_transition','lying_supine'],
    setup:['Lie on your back in tabletop. Hold light resistance from a secure low attachment behind you, keeping its path clear of your face.'],
    cues:['Lower one heel with the knee bent and both hands steady.','Bring the leg back before the lower back arches and alternate sides.'],
    a0:'Lying on the back with both knees bent up and arms steady against a low attachment behind the head.',
    a1:'One bent leg lowered until its heel nears the floor; the torso and hands remain steady.',
    subs:[s('dead_bug','Unloaded trunk-control option without an anchor.')],
  })),
  movement('cable_chair_squat','Low-Cable Chair Squat','cable_squat','squat',['quads','glutes'],['cable_station','chair'],'cable',{
    d:'Squat toward a stable seat while maintaining a two-hand hold on a low cable.',
    set:['gym'],lvl:'beginner',tags:['deep_knee_flexion','deep_hip_flexion'],
    setup:['Position a sturdy chair that cannot move behind you. Face the low pulley with a two-hand grip.'],
    cues:['Lower slowly to the seat without letting the cable pull you forward.','Stand through both feet with the handle close to your chest.'],
    a0:'Standing in front of a chair, facing a low cable.',
    a1:'Hips at the chair and both feet flat while the cable stays in front.',
    subs:[s('cable_goblet_squat','Remove the seat target when comfortable.')],
  }),
  movement('kettlebell_floor_glute_bridge','Kettlebell Floor Glute Bridge','glute_bridge','hip_extension',['glutes'],['kettlebell'],'kettlebell',{
    d:'Floor bridge while steadying one kettlebell on the hips with both hands.',
    tags:['floor_transition','lying_supine'],st:['hamstrings'],
    setup:['Lie down with both feet flat. Position a manageable kettlebell on the hips and steady it with both hands.'],
    cues:['Lift the hips while keeping the bell stable.','Lower under control before changing your grip.'],
    a0:'Lying with knees bent and one bell steadied on the hips.',
    a1:'Hips raised, with the bell still on the hips and supported by the hands.',
    subs:[s('bodyweight_glute_bridge','Same floor bridge without the bell.')],
  }),
  movement('kettlebell_bench_hip_thrust','Kettlebell Bench Hip Thrust','hip_thrust','hip_extension',['glutes'],['kettlebell','flat_bench'],'kettlebell',{
    d:'Bench-supported hip thrust with a single kettlebell steadied at the hips.',
    tags:['floor_transition'],st:['hamstrings'],
    setup:['Brace the bench so it cannot move. Set your upper back against it and steady the bell over the hips.'],
    cues:['Press through your feet until the hips line up with the torso and thighs.','Lower slowly without letting the bench or bell move.'],
    a0:'Upper back on a bench and kettlebell at the hips in the lowered position.',
    a1:'Hips raised with the bell held steady over the pelvis.',
    subs:[s('kettlebell_floor_glute_bridge','Floor version without a bench.')],
  }),
];
