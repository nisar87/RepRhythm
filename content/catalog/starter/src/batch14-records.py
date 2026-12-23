"""Batch 14: seven exercises an assistant could not find while planning (round 2, 24 Dec 2026): incline
barbell press, Smith incline press, single-arm cable pulldown, cable rear delt fly, rope hammer curl,
calf press on the leg press, barbell shrug. Appends draft records to gym.json (review edits are then made
in gym.json, which is the source); poses from packages/mannequin/catalog-poses (tool.ts apply)."""
import json, pathlib
P = pathlib.Path(__file__).resolve().parents[1] / 'gym.json'
gym = json.loads(P.read_text())
have = {e['id'] for e in gym}

def rec(id, name, family, desc, patterns, primary, secondary, equipment, settings, roles, level, execution, load, tags, group, subs, setup, cues, mistakes, a0, a1, aliases=()):
    return {
        'id': id, 'version': 1, 'familyId': family, 'name': name, 'aliases': list(aliases), 'description': desc,
        'patterns': patterns, 'primaryTargets': primary, 'secondaryTargets': secondary, 'equipment': equipment,
        'settings': settings, 'roles': roles, 'level': level, 'execution': execution, 'load': load,
        'demandTags': tags, 'demandTagsReviewed': False, 'similarityGroup': group,
        'substitutions': [{'to': t, 'why': w} for t, w in subs],
        'instructions': {'setup': setup, 'cues': cues, 'mistakes': mistakes},
        'media': {'alt': {'start': a0, 'finish': a1}},
        'provenance': {'source': 'manual', 'license': 'Original (RepRhythm)', 'draftedBy': 'claude-agent', 'promptVersion': 'starter-v1'},
        'review': {'status': 'draft'},
    }

ex = lambda spr, setup, lat='bilateral', ps=False: {'laterality': lat, 'mode': 'reps', 'secondsPerRep': spr, 'perSide': ps, 'setupSeconds': setup}
kg = lambda inc: {'type': 'external_kg', 'increment': inc}
mk = lambda inc: {'type': 'machine_kg', 'increment': inc}
cable = ['cable_station', 'dual_cable_crossover']

NEW = [
  rec('incline_barbell_bench_press', 'Incline Barbell Bench Press', 'incline_press',
      'Barbell press on a bench set to about 30 degrees, from a rack. More upper-chest and front-shoulder work than the flat bench.',
      ['horizontal_push'], ['chest', 'front_delts', 'triceps'], [], [['barbell'], ['squat_rack'], ['adjustable_bench']], ['gym'],
      ['primary', 'secondary'], 'intermediate', ex(3, 60), kg(2.5),
      ['breath_hold_risk', 'heavy_bracing'], 'bench_press_barbell',
      [('incline_dumbbell_press', 'Same incline press with dumbbells.'), ('machine_incline_chest_press', 'Incline press on a guided machine.'), ('barbell_bench_press', 'Flat barbell press.')],
      ['Set the bench to about 30 degrees in a rack, bar just below arm’s reach; set the safety arms.', 'Grip slightly wider than shoulder-width, feet flat, shoulder blades back and down.', 'Unrack with straight arms over the upper chest.'],
      ['Lower the bar to the upper chest, elbows about 45 degrees from your sides.', 'Press up over the shoulders. Breathe out as you press.'],
      ['Bench set too steep, so it turns into a shoulder press.', 'Bouncing the bar off the chest.'],
      'Lying on a 30-degree bench, bar held over the upper chest with arms straight.',
      'Bar lowered to the upper chest, elbows bent.', aliases=['Incline bench press']),
  rec('smith_machine_incline_press', 'Smith Machine Incline Press', 'incline_press',
      'Incline press with the bar running in a Smith machine. The fixed bar path and hooks make it easier to stop safely.',
      ['horizontal_push'], ['chest', 'front_delts', 'triceps'], [], [['smith_machine'], ['adjustable_bench']], ['gym'],
      ['primary', 'secondary'], 'beginner', ex(3, 45), kg(2.5),
      ['breath_hold_risk'], 'bench_press_barbell',
      [('incline_dumbbell_press', 'Free incline press with dumbbells.'), ('machine_incline_chest_press', 'Incline press on a guided machine.'), ('incline_barbell_bench_press', 'Same press with a free barbell.')],
      ['Set the bench to about 30 degrees so the bar lowers to your upper chest; set the safety stops just above your chest.', 'Grip slightly wider than shoulder-width and twist the bar off the hooks.'],
      ['Lower the bar to the upper chest under control, elbows about 45 degrees from your sides.', 'Press up and breathe out. Twist the bar back onto the hooks to finish.'],
      ['Bench placed so the bar lands on the neck or mid-chest.', 'Locking the elbows hard at the top.'],
      'Lying on a 30-degree bench in a Smith machine, bar held up over the upper chest.',
      'Bar lowered to the upper chest.', aliases=['Smith incline bench']),
  rec('single_arm_cable_pulldown', 'Single-Arm Cable Pulldown', 'lat_pulldown',
      'Lat pulldown with one handle, one arm at a time. Lets each side work through a long range.',
      ['vertical_pull'], ['lats'], ['upper_back', 'biceps'], [['lat_pulldown', 'cable_station', 'dual_cable_crossover']], ['gym'],
      ['secondary', 'accessory'], 'beginner', ex(3, 25, 'unilateral', True), mk(2.5),
      [], 'lat_pulldown',
      [('close_grip_lat_pulldown', 'Both arms on the same machine.'), ('wide_grip_lat_pulldown', 'Wide-grip pulldown.'), ('straight_arm_pulldown', 'Lats with straight arms.')],
      ['Fix a single handle at the top pulley; sit or kneel facing it.', 'Hold the handle with one arm straight overhead.'],
      ['Pull the elbow down to your side, toward the hip; keep the chest up.', 'Let the arm rise all the way under control. Do all reps, then switch arms.'],
      ['Twisting the torso to move the weight.', 'Shrugging the shoulder up at the top.'],
      'Seated facing a high pulley, one arm reaching up holding a single handle.',
      'Handle pulled down with the elbow beside the ribs.', aliases=['One-arm lat pulldown']),
  rec('cable_rear_delt_fly', 'Cable Rear Delt Fly', 'rear_delt_fly',
      'Standing between two cables at shoulder height, pull the handles out and back with nearly straight arms. Trains the rear delts with steady tension.',
      ['rear_delt'], ['rear_delts'], ['upper_back'], [['dual_cable_crossover']], ['gym'],
      ['accessory'], 'beginner', ex(3, 25), mk(2.5),
      [], 'rear_delt_fly',
      [('machine_rear_delt_fly', 'Same movement on the reverse pec deck.'), ('dumbbell_rear_delt_fly', 'Chest-supported dumbbell version.'), ('face_pull', 'Rope pull to the face; also works the rear delts.')],
      ['Set both pulleys at shoulder height. Take the left cable in the right hand and the right cable in the left, so they cross.', 'Step back to the middle with arms straight in front, crossed at the wrists.'],
      ['Sweep the arms out and back to the sides, elbows soft, until they are in line with the body.', 'Return slowly to crossed. Keep the shoulders down.'],
      ['Turning it into a row by bending the elbows.', 'Arching the back to finish.'],
      'Standing between two cables, arms straight in front at shoulder height, crossed.',
      'Arms swept out to the sides in line with the body.', aliases=['Cable reverse fly']),
  rec('rope_hammer_curl', 'Rope Hammer Curl', 'hammer_curl',
      'Curl a rope from a low pulley with the palms facing each other. Trains the brachialis and forearm along with the biceps.',
      ['elbow_flexion'], ['biceps', 'forearms'], [], [cable], ['gym'],
      ['accessory'], 'beginner', ex(3, 20), mk(2.5),
      [], 'hammer_curl',
      [('dumbbell_hammer_curl', 'Same curl with dumbbells.'), ('cable_curl', 'Palms-up cable curl.'), ('ez_bar_reverse_curl', 'Palms-down curl for the forearm.')],
      ['Attach a rope to a low pulley and stand close, holding the ends with palms facing each other.'],
      ['Curl up with elbows by your sides, keeping the palms facing in.', 'Lower slowly to straight arms.'],
      ['Elbows drifting forward.', 'Leaning back to lift.'],
      'Standing at a low pulley, arms straight down holding a rope with palms facing each other.',
      'Rope curled to shoulder height, elbows by the sides.', aliases=['Cable rope hammer curl']),
  rec('leg_press_calf_press', 'Calf Press on the Leg Press', 'calf_press',
      'Calf raise on the leg press: legs straight, balls of the feet on the bottom edge of the platform, push with the ankles only.',
      ['calf_raise'], ['calves'], [], [['leg_press']], ['gym'],
      ['accessory'], 'beginner', ex(3, 40), mk(5),
      [], 'calf_raise',
      [('machine_seated_calf_raise', 'Calf raise on a seated machine.'), ('machine_standing_calf_raise', 'Calf raise on a standing machine.'), ('bodyweight_calf_raise', 'Calf raise on a step.')],
      ['Sit in the leg press and put the balls of your feet on the bottom edge of the platform, heels hanging.', 'Press the platform up with straight legs but keep the safety handles locked in.'],
      ['Let the platform push your toes back into a deep stretch, then press it away with your ankles.', 'Knees stay straight but not locked.'],
      ['Feet sliding off the edge.', 'Bending the knees to move the weight.'],
      'Reclined in a leg press, legs straight, toes pulled back with the platform lowered.',
      'Ankles pointed, pressing the platform away with the toes.', aliases=['Leg press calf raise']),
  rec('barbell_shrug', 'Barbell Shrug', 'shrug',
      'Stand holding a barbell at arm’s length and lift the shoulders straight up toward the ears. Trains the upper traps.',
      ['scapular'], ['traps'], ['forearms'], [['barbell'], ['squat_rack']], ['gym'],
      ['accessory'], 'beginner', ex(3, 40), kg(2.5),
      ['grip_intensive'], 'shrug',
      [('dumbbell_shrug', 'Same shrug with dumbbells.'), ('low_cable_shrug', 'Shrug at a low cable.')],
      ['Set the bar in a rack at mid-thigh height. Grip it just outside the thighs and stand up with it.'],
      ['Lift the shoulders straight up toward the ears, pause, then lower slowly.', 'Arms stay straight; do not roll the shoulders.'],
      ['Bending the elbows to pull.', 'Jerking the bar with the legs.'],
      'Standing tall holding a barbell at arm’s length, shoulders relaxed.',
      'Shoulders lifted toward the ears.'),
]
added = [e for e in NEW if e['id'] not in have]
P.write_text(json.dumps(gym + added, indent=2, ensure_ascii=False) + '\n')
print('added', [e['id'] for e in added])
