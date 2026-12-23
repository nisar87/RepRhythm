"""Batch 13: seven exercises found missing while an assistant built a plan (Smith row, wrist and reverse
wrist curls, EZ-bar reverse curl, barbell wrist curl, single-leg press, incline dumbbell curl).
Appends draft records to gym.json (review edits were then made in gym.json, which is the source); poses from packages/mannequin/catalog-poses (tool.ts apply)."""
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
seat = ['flat_bench', 'adjustable_bench', 'chair']

NEW = [
  rec('smith_machine_bent_over_row', 'Smith Machine Bent-Over Row', 'smith_row',
      'Barbell bent-over row with the bar running in a Smith machine, so the bar path is fixed.',
      ['horizontal_pull'], ['lats', 'upper_back'], ['biceps', 'rear_delts', 'lower_back'], [['smith_machine']], ['gym'],
      ['primary', 'secondary'], 'intermediate', ex(3, 30), kg(2.5),
      ['heavy_bracing', 'breath_hold_risk', 'grip_intensive'], 'row_bent_over',
      [('machine_chest_supported_row', 'Supported row without the hinge.'), ('seated_cable_row', 'Seated cable row; no hinge to hold.'),
       ('one_arm_dumbbell_row', 'Bench-supported one-arm row.'), ('barbell_bent_over_row', 'Same row with a free barbell.')],
      ['Set the bar on the hooks at about knee height and stand close, mid-foot under the bar.',
       'Grip just outside shoulder-width, palms facing you, then twist the bar off the hooks.',
       'Soften the knees and hinge at the hips until your torso is about 45 degrees, back flat.'],
      ['The bar runs straight up and down, so keep the same hinge and pull it to your lower ribs.',
       'Breathe out as you pull; lower under control to straight arms, then rack it by twisting the bar back onto the hooks.'],
      ['Standing up more each rep to heave the bar.', 'Rounding the lower back.', 'Standing so far back the bar drags down your thighs.'],
      'Hinged at about 45 degrees in a Smith machine, arms straight holding the bar.',
      'Bar pulled to the lower ribs while the torso stays hinged.', aliases=['Smith row']),
  rec('ez_bar_reverse_curl', 'EZ-Bar Reverse Curl', 'reverse_curl',
      'Curl with an EZ bar held palms down. Trains the top of the forearm (brachioradialis) and the brachialis with the biceps.',
      ['elbow_flexion'], ['forearms', 'biceps'], [], [['ez_bar']], ['gym'], ['accessory'], 'beginner', ex(3, 20), kg(2.5),
      ['grip_intensive'], 'hammer_curl',
      [('dumbbell_hammer_curl', 'Neutral-grip curl; also trains the forearm.'), ('ez_bar_curl', 'Same bar with palms up.'), ('cable_curl', 'Curl with constant cable tension.')],
      ['Stand tall holding an EZ bar on its outer angled grips, palms facing down, arms straight.'],
      ['Curl the bar up with elbows by your sides and wrists straight, in line with the forearms.',
       'Lower slowly to straight arms. Use a lighter weight than for a normal curl.'],
      ['Wrists bending back as the bar rises.', 'Swinging the torso to start the lift.'],
      'Standing tall, arms straight down holding an EZ bar palms down in front of the thighs.',
      'Bar curled to shoulder height with palms still facing down, elbows by the sides.', aliases=['Reverse-grip curl']),
  rec('dumbbell_wrist_curl', 'Dumbbell Wrist Curl', 'wrist_curl',
      'Seated wrist curl with dumbbells, forearms resting on the thighs, palms up. Trains the forearm flexors.',
      ['wrist_flexion'], ['forearms'], [], [['dumbbell'], seat], ['gym', 'home'], ['accessory'], 'beginner', ex(2.5, 15), kg(1),
      ['wrist_extension_load', 'grip_intensive'], 'wrist_curl',
      [('barbell_wrist_curl', 'Same movement with a barbell.'), ('dumbbell_hammer_curl', 'Curl that also trains the forearm, with no wrist bending.')],
      ['Sit on the end of a bench or a sturdy chair and lean forward.', 'Rest your forearms along your thighs, palms up, so your wrists are just past your knees, a light dumbbell in each hand.'],
      ['Let the dumbbells lower slowly as far as is comfortable, keeping hold of them.', 'Curl your wrists up as far as they go; only your hands move.'],
      ['Lifting the forearms off the thighs.', 'Letting the dumbbells roll onto the fingertips with a heavy weight.'],
      'Seated, leaning forward, forearms on the thighs, palms up, hands lowered toward the floor holding dumbbells.',
      'Same position with the wrists curled up, forearms still on the thighs.'),
  rec('barbell_wrist_curl', 'Barbell Wrist Curl', 'wrist_curl',
      'Seated wrist curl with a barbell, forearms resting on the thighs, palms up. Trains the forearm flexors.',
      ['wrist_flexion'], ['forearms'], [], [['barbell'], ['flat_bench', 'adjustable_bench']], ['gym'], ['accessory'], 'beginner', ex(2.5, 20), kg(2.5),
      ['wrist_extension_load', 'grip_intensive'], 'wrist_curl',
      [('dumbbell_wrist_curl', 'Same movement with dumbbells.'), ('dumbbell_hammer_curl', 'Curl that also trains the forearm, with no wrist bending.')],
      ['Sit on the end of a bench and lean forward.', 'Rest your forearms along your thighs, palms up, hands shoulder-width on a light barbell, wrists just past your knees.'],
      ['Let the bar lower slowly as far as is comfortable, keeping hold of it.', 'Curl your wrists up as far as they go; only your hands move.'],
      ['Lifting the forearms off the thighs.', 'Using so much weight the bar rolls out of the fingers.'],
      'Seated, leaning forward, forearms on the thighs, palms up, holding a barbell with the hands lowered.',
      'Same position with the wrists curled up, bar raised.'),
  rec('dumbbell_reverse_wrist_curl', 'Dumbbell Reverse Wrist Curl', 'reverse_wrist_curl',
      'Seated wrist curl with palms down. Trains the forearm extensors on the back of the forearm.',
      ['wrist_extension'], ['forearms'], [], [['dumbbell'], seat], ['gym', 'home'], ['accessory'], 'beginner', ex(2.5, 15), kg(1),
      ['grip_intensive'], 'reverse_wrist_curl',
      [('ez_bar_reverse_curl', 'Palms-down curl; also trains the back of the forearm.')],
      ['Sit on the end of a bench or a sturdy chair and lean forward.', 'Rest your forearms along your thighs, palms down, wrists just past your knees, a light dumbbell in each hand.'],
      ['Lower the backs of your hands slowly, then lift them as high as they go.', 'Use a light weight: this side of the forearm is much weaker.'],
      ['Lifting the forearms off the thighs.', 'Bouncing the weight up.'],
      'Seated, leaning forward, forearms on the thighs, palms down, hands lowered holding light dumbbells.',
      'Same position with the backs of the hands lifted.'),
  rec('single_leg_press', 'Single-Leg Press', 'leg_press',
      'Leg press with one leg at a time: hard leg work with much less total weight on the machine.',
      ['squat'], ['quads', 'glutes'], ['adductors'], [['leg_press']], ['gym'], ['secondary', 'accessory'], 'intermediate',
      ex(3, 45, 'unilateral', True), {'type': 'machine_kg', 'increment': 5},
      ['deep_knee_flexion', 'deep_hip_flexion'], 'leg_press_machine',
      [('leg_press', 'Both legs on the same machine.'), ('leg_extension', 'Quads only, no hip bend.'), ('dumbbell_bulgarian_split_squat', 'One-leg work with dumbbells.')],
      ['Sit with your back and hips flat on the pad.', 'Put one foot in the middle of the platform, rest the other foot on the frame, and hold the side handles.', 'Start with about a third of your two-leg weight.'],
      ['Lower until your knee is bent about 90 degrees, without your hip rolling off the pad.', 'Press back up without locking the knee. Do all reps, then switch legs.'],
      ['Hips lifting off the pad at the bottom.', 'Knee caving inward.'],
      'Reclined on a 45-degree leg press, one foot on the platform with the leg nearly straight.',
      'Knee bent about 90 degrees with the platform lowered.', aliases=['One-leg leg press']),
  rec('incline_dumbbell_curl', 'Incline Dumbbell Curl', 'incline_curl',
      'Curl lying back on an incline bench with the arms hanging behind the body, which trains the biceps at a long length.',
      ['elbow_flexion'], ['biceps'], ['forearms'], [['dumbbell'], ['adjustable_bench']], ['gym', 'home'], ['accessory'], 'intermediate', ex(3.5, 20), kg(2),
      [], 'biceps_curl',
      [('dumbbell_curl', 'Standing curl with dumbbells.'), ('cable_curl', 'Curl with constant cable tension.'), ('ez_bar_curl', 'Curl with an EZ bar.')],
      ['Set an adjustable bench to about 45 to 60 degrees and sit back against it, feet flat.', 'Let your arms hang straight down, palms forward, a dumbbell in each hand.'],
      ['Curl up while your upper arms stay hanging; do not let the elbows swing forward.', 'Lower slowly all the way to straight arms.'],
      ['Shoulders rolling forward off the bench.', 'Elbows moving forward to finish the curl.'],
      'Reclined on an incline bench, arms hanging straight down behind the torso line holding dumbbells.',
      'Dumbbells curled up while the upper arms still hang down.'),
]
added = [e for e in NEW if e['id'] not in have]
P.write_text(json.dumps(gym + added, indent=2, ensure_ascii=False) + '\n')
print('added', [e['id'] for e in added])
