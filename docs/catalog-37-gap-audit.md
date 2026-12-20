# Audit of the 37 remaining exercise coverage combinations

Baseline commit `194c838`. Reviewed the starter and imported catalog before choosing variants. The coverage report counts any two matching catalog records as coverage, including imports and drafts. The release review gate controls prescription separately.

Added **13 illustrated draft exercises**. **11 of 37** original combinations now have at least two records. **26** are still below that threshold. The extra long-band prone curl also gives the already-covered long-band knee-flexion row a floor alternative.

| Pattern | Primary target | Equipment | Before | After | Review outcome |
|---|---|---|---:|---:|---|
| hip_extension | hamstrings | mini_band | 0 | 0 | Keep primary hamstring work under a suitable hinge or knee-flexion pattern. Existing hip-extension entries do not justify extra primary labels. |
| hip_extension | lower_back | mini_band | 0 | 0 | Hip-extension entries can load the lower back secondarily. Review lumbar-focused work under its own movement pattern. |
| hip_extension | hamstrings | long_band | 0 | 0 | Keep primary hamstring work under a suitable hinge or knee-flexion pattern. Existing hip-extension entries do not justify extra primary labels. |
| hip_extension | lower_back | long_band | 0 | 0 | Hip-extension entries can load the lower back secondarily. Review lumbar-focused work under its own movement pattern. |
| hip_abduction | glute_med | long_band | 1 | 2 | Added a side-lying cuff variant alongside the standing cuff movement. |
| knee_flexion | hamstrings | mini_band | 0 | 2 | Added prone and chair-supported standing curls with different setups. |
| knee_extension | quads | long_band | 1 | 2 | Added planted-foot terminal extension alongside the seated long-band knee extension. |
| calf_raise | calves | long_band | 1 | 2 | Added a visual, reviewable floor variation. The imported entry describes handles; this draft documents and illustrates the handle-free long-loop setup. |
| rear_delt | rear_delts | mini_band | 0 | 0 | Mini-loop tension and useful range require validation. Long-band pull-aparts and fly variants already cover the movement with compatible equipment. |
| shoulder_rotation | rear_delts | mini_band | 0 | 0 | Review rotator-cuff taxonomy before counting external rotation as primary rear-delt work. |
| scapular | traps | mini_band | 0 | 0 | Review a mini-loop movement with genuine primary trap loading. Existing long-band and loaded alternatives need different gear. |
| core_anti_extension | abs | long_band | 1 | 2 | Added heel taps alongside the static dead bug hold. |
| core_rotation | obliques | long_band | 0 | 0 | Open. A resisted rotation needs a usable anchor setup and a view that shows the torso turning. |
| squat | quads | cable | 1 | 2 | Added a stable seat target alongside the free cable goblet squat. |
| squat | glutes | cable | 1 | 2 | Same chair squat, counted here because glutes are also a primary target. |
| lunge | glutes | barbell | 1 | 1 | Existing barbell reverse lunge. Defer a second version until its rack clearance and balance demands can be illustrated. |
| step_up | glutes | barbell | 1 | 1 | Existing barbell forward step-up. Defer a second version until the platform and loading can be illustrated reliably. |
| hip_extension | hamstrings | barbell | 0 | 0 | Keep primary hamstring work under a suitable hinge or knee-flexion pattern. Existing hip-extension entries do not justify extra primary labels. |
| hip_extension | lower_back | barbell | 0 | 0 | Hip-extension entries can load the lower back secondarily. Review lumbar-focused work under its own movement pattern. |
| hip_extension | hamstrings | dumbbell | 0 | 0 | Keep primary hamstring work under a suitable hinge or knee-flexion pattern. Existing hip-extension entries do not justify extra primary labels. |
| hip_extension | lower_back | dumbbell | 0 | 0 | Hip-extension entries can load the lower back secondarily. Review lumbar-focused work under its own movement pattern. |
| hip_extension | glutes | kettlebell | 0 | 2 | Added floor bridge and bench-supported thrust. |
| hip_extension | hamstrings | kettlebell | 0 | 0 | Keep primary hamstring work under a suitable hinge or knee-flexion pattern. Existing hip-extension entries do not justify extra primary labels. |
| hip_extension | lower_back | kettlebell | 0 | 0 | Hip-extension entries can load the lower back secondarily. Review lumbar-focused work under its own movement pattern. |
| hip_extension | hamstrings | cable | 1 | 1 | Keep primary hamstring work under a suitable hinge or knee-flexion pattern. Existing hip-extension entries do not justify extra primary labels. |
| hip_extension | lower_back | cable | 0 | 0 | Hip-extension entries can load the lower back secondarily. Review lumbar-focused work under its own movement pattern. |
| hip_extension | hamstrings | machine | 0 | 0 | Keep primary hamstring work under a suitable hinge or knee-flexion pattern. Existing hip-extension entries do not justify extra primary labels. |
| hip_extension | lower_back | machine | 0 | 0 | Hip-extension entries can load the lower back secondarily. Review lumbar-focused work under its own movement pattern. |
| hip_abduction | glute_med | cable | 1 | 2 | Added a side-lying cuff variant alongside the standing cable movement. |
| hip_adduction | adductors | bodyweight | 1 | 1 | Existing side-lying adduction. A Copenhagen variation needs separate support and leverage review. |
| knee_flexion | hamstrings | cable | 1 | 2 | Added a prone low-pulley curl alongside the standing curl. |
| knee_flexion | hamstrings | dumbbell | 0 | 0 | Defer a foot-held dumbbell curl pending a secure loading method. Existing cuff and machine curls need different gear. |
| knee_extension | quads | cable | 1 | 1 | Existing low-cable seated knee extension. Defer a second version pending a stable cuff and line of pull. |
| knee_extension | quads | bodyweight | 1 | 1 | Existing seated unloaded extension. A reverse Nordic requires its own progression, range and load review. |
| horizontal_pull | lats | bodyweight | 0 | 0 | Inverted rows require a suitable bar, rings or a stable fixture. Verify eligibility under an explicit equipment family. |
| core_anti_extension | abs | cable | 1 | 2 | Added heel taps alongside the static dead bug hold. |
| core_rotation | obliques | bodyweight | 1 | 1 | One option exists. A second needs visible active trunk rotation and a clear distinction from a side bend or anti-rotation. |

Reference checks focused on the prone curl and supported mini-band curl setup. The catalog illustrations are original RepRhythm pose data. The mini-band anchor and resistance path should receive particular attention during exercise approval.

The home priority tests previously promoted every starter record to approved. With the two new mini-band curls promoted, the balanced baseline gains hamstring work, and the existing priority assertions fail. The two priority fixtures keep those curls in their real draft state. The planner branch should reassess the incremental priority behaviour in a broader approved catalog before approving the curls.
