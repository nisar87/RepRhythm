import { movement } from './equipment-expansion.mjs';
import { s } from './lib.mjs';

const both = ['gym', 'home'];
const gym = ['gym'];
const one = { lat: 'unilateral', ps: true };
const lower = ['deep_knee_flexion', 'deep_hip_flexion', 'balance_demanding'];
const bracing = ['heavy_bracing', 'breath_hold_risk', 'grip_intensive'];
const assist = ['accessory'];

export const remainingGapExercises = [
  movement('mini_band_chair_squat', 'Mini-Band Chair Squat', 'chair_sit_to_stand', 'squat', ['quads', 'glutes'], ['mini_loop_band','chair'], 'band', {
    d: 'Sit and stand from a stable chair with a mini loop above the knees.',
    lvl: 'beginner', tags: ['deep_knee_flexion'],
    setup: ['Use a sturdy chair against a wall. Put a light mini loop above the knees.'],
    cues: ['Stand through both feet without letting the knees pull inward.', 'Sit back onto the chair under control.'],
    a0: 'Sitting with both feet flat and a mini loop above the knees.',
    a1: 'Standing in front of the chair with the loop still above the knees.',
    subs: [s('chair_sit_to_stand', 'Remove the band for a lighter option.')],
  }),
  movement('long_band_chair_squat', 'Long-Band Chair Squat', 'chair_sit_to_stand', 'squat', ['quads', 'glutes'], ['long_loop_band','chair'], 'band', {
    d: 'Sit to a stable seat with a long band anchored beneath both feet.',
    lvl: 'beginner', tags: ['deep_knee_flexion'],
    setup: ['Place a sturdy chair against a wall. Pin the band beneath both feet and hold the upper part near the shoulders.'],
    cues: ['Rise with both feet planted and the hands at the shoulders.', 'Sit under control and keep the band pinned throughout.'],
    a0: 'Seated on a chair with a long band under both feet and held at the shoulders.',
    a1: 'Standing tall in front of the chair with the same band placement.',
    subs: [s('long_band_squat', 'Use the same band without the chair target.')],
  }),
  movement('mini_band_step_up', 'Mini-Band Forward Step-Up', 'step_up', 'step_up', ['quads','glutes'], ['mini_loop_band','step_or_box'], 'band', {
    d: 'Forward low step-up with a light mini loop above the knees.',
    ...one, lvl: 'intermediate', tags: ['balance_demanding'],
    setup: ['Use a stable, low step. Set a light loop above both knees and place one whole foot on the step.'],
    cues: ['Stand up through the planted foot with the knee following the toes.', 'Step down slowly. Repeat on the other side.'],
    a0: 'Facing the step with one foot on it and a mini loop above the knees.',
    a1: 'Standing on the step with the loop still above the knees.',
    subs: [s('bodyweight_step_up', 'Use the same step without the loop.')],
  }),
  ...[
    ['lateral_step_up','Bodyweight Lateral Step-Up',[], 'bodyweight',''],
    ['dumbbell_lateral_step_up','Dumbbell Lateral Step-Up',['dumbbell'],'dumbbell',' Hold a dumbbell at each side.'],
    ['mini_band_lateral_step_up','Mini-Band Lateral Step-Up',['mini_loop_band'],'band',' Place a light loop above both knees.'],
  ].map(([id,name,extra,load,gear])=>movement(id,name,'lateral_step_up','step_up',['quads','glutes'],['step_or_box',...extra],load,{
    d: 'Step sideways up onto a stable low platform.'+gear,
    ...one, tags: ['balance_demanding'],
    setup: ['Stand sideways to a stable low step. Put the nearer foot fully on it.'+gear],
    cues: ['Press through the foot on the step to stand tall.', 'Lower the other foot to the floor with control, then switch sides.'],
    a0: 'Facing forward with the nearer foot on a step beside the body.'+gear,
    a1: 'Standing upright on the step after moving sideways.'+gear,
    subs: id==='lateral_step_up' ? [s('bodyweight_step_up','Forward step-up on the same platform.')] : [s('lateral_step_up','Remove the extra load and keep the side step.')],
  })),
  movement('cable_split_squat','Low-Cable Split Squat','cable_lunge','lunge',['quads','glutes'],['cable_station'],'cable',{
    d: 'Stationary split squat facing a low cable with the handle held near the chest.',
    ...one, set:gym, tags:lower,
    setup:['Face the low pulley and hold the handle in both hands. Take a comfortable split stance.'],
    cues:['Bend both knees while keeping the feet in place.','Rise through the front foot without the cable pulling you forward.'],
    a0:'Standing in a split stance facing a low pulley.',
    a1:'Lowered in the same split stance, with the cable in front.',
    subs:[s('cable_reverse_lunge','Stepping variation with the same cable.')],
  }),
  movement('low_cable_romanian_deadlift','Low-Cable Romanian Deadlift','romanian_deadlift','hinge',['hamstrings','glutes'],['cable_station'],'cable',{
    d:'Hip hinge facing a low pulley with the handle held in both hands.',
    set:gym, tags:bracing,
    setup:['Face a low cable with a two-hand handle. Step back enough to keep the stack clear.'],
    cues:['Send the hips back as your arms remain long.','Stand without pulling the handle upward with the arms.'],
    a0:'Standing facing the low pulley, holding the handle in front of the thighs.',
    a1:'Hip-hinged position with the handle in front of the shins and the pulley ahead.',
    subs:[s('cable_pull_through','Hinge with the cable behind you.')],
  }),
  movement('barbell_reverse_lunge','Barbell Reverse Lunge','reverse_lunge','lunge',['quads','glutes'],['barbell','squat_rack'],'barbell',{
    d:'Reverse lunge with a barbell on the upper back, using a rack for setup.',
    ...one, set:gym, lvl:'advanced', tags:[...lower,...bracing,'spinal_axial_loading'],
    setup:['Unrack a manageable bar with it supported across the upper back. Start with clear space behind you.'],
    cues:['Step back into a controlled lunge.','Return through the front foot without turning. Re-rack after the set.'],
    a0:'Standing with a barbell across the upper back.',
    a1:'Back knee lowered in a lunge with the bar still on the upper back.',
    subs:[s('dumbbell_reverse_lunge','Use dumbbells at the sides instead.')],
  }),
  movement('barbell_forward_step_up','Barbell Forward Step-Up','step_up','step_up',['quads','glutes'],['barbell','squat_rack','step_or_box'],'barbell',{
    d:'Forward step-up with a barbell across the upper back and a rack for setup.',
    ...one, set:gym, lvl:'advanced', tags:[...bracing,'spinal_axial_loading','balance_demanding'],
    setup:['Use a solid low step. Unrack a manageable bar before placing the whole working foot on the step.'],
    cues:['Stand through the foot on the platform without hopping.','Step down slowly and re-rack the bar when finished.'],
    a0:'One foot on a low platform with a barbell across the upper back.',
    a1:'Standing tall on the platform with the bar in the same position.',
    subs:[s('dumbbell_step_up','Use dumbbells instead of a barbell.')],
  }),
  movement('barbell_bent_over_row','Barbell Bent-Over Row','barbell_row','horizontal_pull',['lats','upper_back'],['barbell'],'barbell',{
    d:'Row a barbell with both hands from a standing hip hinge.',
    set:gym, tags:bracing, st:['biceps'],
    setup:['Take an overhand grip on a barbell and hinge so it hangs below the shoulders.'],
    cues:['Pull the bar toward the lower ribs without rising out of the hinge.','Lower under control before starting the next repetition.'],
    a0:'Holding a barbell with straight arms in a standing hip hinge.',
    a1:'Barbell near the lower ribs while the torso stays hinged.',
    subs:[s('bent_over_dumbbell_row','Same hinge and row with two dumbbells.')],
  }),
  movement('dumbbell_bench_hip_thrust','Dumbbell Bench Hip Thrust','hip_thrust','hip_extension',['glutes'],['dumbbell','flat_bench'],'dumbbell',{
    d:'Hip thrust with the upper back on a bench and one dumbbell steadied at the hips.',
    tags:['floor_transition'], st:['hamstrings'],
    setup:['Brace the bench against movement. Support the upper back on the bench edge and steady one dumbbell over the hips.'],
    cues:['Lift the hips until the torso and thighs form a line.','Lower under control with the bench and feet staying in place.'],
    a0:'Upper back on a bench, feet planted, holding a dumbbell at the hips.',
    a1:'Hips raised, with the dumbbell steadied by both hands.',
    subs:[s('dumbbell_floor_glute_bridge','Floor option without a bench.')],
  }),
  movement('standing_bodyweight_hip_abduction','Supported Standing Hip Abduction','standing_hip_abduction','hip_abduction',['glute_med'],['chair'],'bodyweight',{
    d:'Raise one leg to the side while holding a stable chair for balance.',
    ...one, roles:assist, lvl:'beginner', tags:['balance_demanding'],
    setup:['Stand by a stable chair that cannot slide. Touch the chair lightly for balance.'],
    cues:['Lift one leg sideways with the toes pointing forward.','Lower under control without leaning to the other side.'],
    a0:'Standing upright beside a chair, feet together.',
    a1:'One leg lifted sideways, with the standing foot and torso steady.',
    subs:[s('unloaded_side_lying_hip_abduction','Floor variation without a chair.')],
  }),
  movement('bodyweight_side_lying_hip_adduction','Side-Lying Hip Adduction','side_lying_hip_adduction','hip_adduction',['adductors'],[],'bodyweight',{
    d:'Lift the bottom leg from a supported side-lying position.',
    ...one, roles:assist, lvl:'beginner', tags:['floor_transition'],
    setup:['Lie on one side. Put the top foot on the floor in front of the bottom leg.'],
    cues:['Keep the bottom leg straight as you lift it slightly.','Lower slowly without rolling the pelvis.'],
    a0:'Side-lying with the top leg bent and supported in front.',
    a1:'Bottom leg lifted slightly while the top leg stays supported.',
  }),
  movement('kettlebell_curl','Two-Hand Kettlebell Curl','kettlebell_curl','elbow_flexion',['biceps'],['kettlebell'],'kettlebell',{
    d:'Bilateral curl holding one kettlebell at the sides of its handle.',
    roles:assist, lvl:'beginner', tags:['grip_intensive'],
    setup:['Hold the sides of the kettlebell handle in both hands in front of the thighs.'],
    cues:['Curl while the upper arms stay by your sides.','Lower the bell without leaning or swinging.'],
    a0:'Standing with a single kettlebell in both hands and arms long.',
    a1:'Elbows bent with the single bell in both hands.',
    subs:[s('kettlebell_single_arm_curl','One side at a time with an appropriate bell.')],
  }),
  movement('kettlebell_single_arm_curl','Single-Arm Kettlebell Curl','kettlebell_curl','elbow_flexion',['biceps'],['kettlebell'],'kettlebell',{
    d:'Curl one kettlebell at a time without moving the shoulder or torso.',
    ...one, roles:assist, lvl:'intermediate', tags:['grip_intensive'],
    setup:['Take a secure grip on one kettlebell at the side, with room for the bell to hang freely.'],
    cues:['Bend the working elbow while the upper arm stays still.','Lower slowly, then perform the other side.'],
    a0:'Standing with a kettlebell in one hand and both arms down.',
    a1:'The kettlebell lifted by bending one elbow while the other arm stays down.',
    subs:[s('kettlebell_curl','Use both hands on one bell.')],
  }),
  movement('dumbbell_side_bend','Single-Dumbbell Side Bend','loaded_side_bend','core_lateral',['obliques'],['dumbbell'],'dumbbell',{
    d:'Controlled side bend with one dumbbell held at the side.',
    ...one, roles:assist, lvl:'intermediate', tags:['grip_intensive'],
    setup:['Stand upright with one dumbbell at the side.'],
    cues:['Slide the weight a short distance down the side without rotating.', 'Return to upright and repeat on the other side.'],
    a0:'Standing front-on with one dumbbell beside the thigh.',
    a1:'Torso tilted slightly toward the dumbbell while the hips and feet stay in place.',
    subs:[s('side_plank','Unloaded floor-based lateral trunk work.')],
  }),
  ...[
    ['split_stance_cable_pallof','Split-Stance Cable Pallof Press',['cable_station'],'cable',gym,'cable'],
    ['split_stance_band_pallof','Split-Stance Long-Band Pallof Press',['long_loop_band','rated_anchor_point'],'band',both,'band'],
  ].map(([id,name,equipment,load,set,resistance])=>movement(id,name,'pallof_press','core_anti_rotation',['obliques','abs'],equipment,load,{
    d:'Anti-rotation press from a staggered stance using a '+resistance+'.',
    ...one, set, roles:assist, tags:['balance_demanding'],
    setup:['Stand side-on to the chest-height '+resistance+' with one foot slightly forward and both feet planted.'],
    cues:['Press the hands forward without letting the torso rotate.','Return to the chest slowly. Change sides after the set.'],
    a0:'Standing sideways to the '+resistance+' with feet staggered and hands near the chest.',
    a1:'Arms extended forward in the same stance with the torso unchanged.',
    subs:[s(resistance==='cable'?'pallof_press':'long_band_pallof_press','Square-stance variation using the same equipment.')],
  })),
];

remainingGapExercises.push(
  movement('machine_assisted_chin_up','Assisted Machine Chin-Up (Underhand)','pull_up','vertical_pull',['lats','biceps'],['assisted_pullup_machine'],'assisted',{
    d:'Counterweighted chin-up using an underhand grip on a compatible assistance machine.',
    set:gym, lvl:'beginner', tags:['kneeling','grip_intensive'], st:['upper_back'],
    setup:['Use a machine with handles that allow an underhand grip. Set enough assistance for a controlled repetition and mount the pad as directed.'],
    cues:['Pull your elbows down until the chin is near handle height.','Lower in control while keeping the knee pad beneath you.'],
    a0:'Kneeling on the assistance pad with arms long and palms facing the body.',
    a1:'Chin near handle height, knees still on the assistance pad.',
    subs:[s('machine_assisted_pull_up','Overhand alternative on the same machine.')],
  }),
  movement('long_band_half_kneeling_pulldown','Half-Kneeling Long-Band Lat Pulldown','band_pulldown','vertical_pull',['lats'],['long_loop_band','rated_anchor_point'],'band',{
    d:'Two-hand pulldown from a half-kneeling position beneath a rated high anchor.',
    tags:['kneeling','floor_transition','grip_intensive'], st:['biceps'],
    setup:['Connect an intact band to a rated high anchor. Face it, kneel on one knee, plant the other foot, and take the band in both hands.'],
    cues:['Drive the elbows down while keeping the torso upright.','Return with control and alternate the kneeling leg on the next set.'],
    a0:'Half-kneeling, reaching up to a band secured above head height.',
    a1:'Half-kneeling in the same position with elbows pulled alongside the ribs.',
    subs:[s('long_band_anchored_lat_pulldown','Seated option when a chair is available.')],
  }),
  movement('quadruped_shoulder_tap','Quadruped Shoulder Tap','shoulder_tap','core_anti_rotation',['abs','obliques'],[],'bodyweight',{
    d:'Lift one hand from hands and knees while keeping the ribcage and pelvis steady.',
    ...one, lvl:'beginner', roles:assist, tags:['floor_transition','kneeling','wrist_extension_load'],
    setup:['Start on hands and knees, hands under shoulders and knees under hips.'],
    cues:['Lift one hand and touch the opposite shoulder without twisting.','Put the hand back down slowly and repeat on the other side.'],
    a0:'Hands and knees supporting a level torso.',
    a1:'One hand touches the opposite shoulder while the other hand and both knees remain planted.',
    subs:[s('bird_dog','Another quadruped trunk-control exercise.')],
  }),
  movement('high_plank_shoulder_tap','High Plank Shoulder Tap','shoulder_tap','core_anti_rotation',['abs','obliques'],[],'bodyweight',{
    d:'Perform alternating shoulder taps from a high plank with feet set wide.',
    ...one, roles:assist, tags:['floor_transition','wrist_extension_load','balance_demanding'],
    setup:['Start with hands below shoulders and feet wide enough to keep the hips steady.'],
    cues:['Touch one hand to the opposite shoulder without turning the hips.','Return the hand to the floor slowly before switching sides.'],
    a0:'High plank with straight arms and a wide foot stance.',
    a1:'One hand touches the opposite shoulder while the other hand and both feet remain planted.',
    subs:[s('quadruped_shoulder_tap','Knees-down progression with a shorter lever.')],
  }),
);

remainingGapExercises.push(
  ...[
    ['dumbbell_shrug','Dumbbell Shrug','dumbbell','dumbbell',both,'a dumbbell in each hand'],
    ['low_cable_shrug','Low-Cable Shrug','cable_station','cable',gym,'a low-cable handle in both hands'],
  ].map(([id,name,item,load,set,grip])=>movement(id,name,'shrug','scapular',['traps'],[item],load,{
    d:'Raise and lower the shoulders with the elbows straight.',
    set, lvl:'beginner', roles:assist, tags:['grip_intensive'],
    setup:['Stand tall and hold '+grip+' with arms long.'],
    cues:['Lift the shoulders toward the ears without bending the elbows.','Lower smoothly without rolling the shoulders.'],
    a0:'Standing with '+grip+' and shoulders relaxed.',
    a1:'Shoulders lifted with the elbows still straight.',
  })),
  movement('machine_single_arm_lateral_raise','Single-Arm Machine Lateral Raise','lateral_raise','shoulder_raise',['side_delts'],['lateral_raise_machine'],'machine',{
    d:'Raise one arm at a time on an independently moving lateral-raise machine.',
    set:gym,...one,lvl:'beginner',roles:assist,
    setup:['Use a machine with independent arms. Set the seat so the shoulder lines up with its pivot.'],
    cues:['Lift one arm against its pad without leaning or shrugging.','Lower in control and repeat on the other side.'],
    a0:'Seated at a lateral-raise machine with both arms down.',
    a1:'One arm is raised while the other remains alongside the body.',
    subs:[s('machine_lateral_raise','Raise both sides together on a compatible machine.')],
  }),
);

remainingGapExercises.push(
  movement('seated_unloaded_knee_extension','Seated Knee Extension (No Added Load)','knee_extension','knee_extension',['quads'],['chair'],'bodyweight',{
    d:'Straighten one knee from a stable chair without a machine, band or weight.',
    ...one,lvl:'beginner',roles:assist,
    setup:['Sit upright on a stable chair with both feet on the floor.'],
    cues:['Straighten one knee while keeping the thigh on the seat.','Lower slowly and repeat on the other side.'],
    a0:'Sitting upright on a chair with both knees bent.',
    a1:'One lower leg extends forward while the other foot stays planted.',
  }),
  ...[
    ['band_dead_bug_hold','Long-Band Dead Bug',['long_loop_band','rated_anchor_point'],'band',both,'band'],
    ['cable_dead_bug_hold','Low-Cable Dead Bug',['cable_station'],'cable',gym,'cable'],
  ].map(([id,name,equipment,load,set,resistance])=>movement(id,name,'dead_bug','core_anti_extension',['abs'],equipment,load,{
    d:'Hold a light '+resistance+' above the chest while alternating controlled leg reaches.',
    set,...one,lvl:'intermediate',roles:assist,tags:['floor_transition','lying_supine'],
    setup:[resistance==='band' ? 'Check a rated low anchor behind your head and a secure two-hand band grip.' : 'Use a low pulley behind the head. Keep the handle and cable away from the face.', 'Lie on your back with both knees bent up and hold the resistance above the chest.'],
    cues:['Reach one leg away while keeping the arms still and the ribs and pelvis steady.','Return before the lower back arches, then alternate legs.'],
    a0:'Lying on the back with knees raised and arms steady against a low anchor behind the head.',
    a1:'One leg extends while both hands hold the same position above the chest.',
    subs:[s('dead_bug','Use the same trunk-control movement without external resistance.')],
  })),
);
