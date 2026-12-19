# Legibility review of the sample illustrations

I reviewed the PNGs in `out/` (pair at 340 px wide, start still at 160 px, dark
theme, and a stacked layout for the bridge) and tried to read each one as
someone who does not know the movement. Regenerate them with
`npx tsx samples/render-samples.ts`.

## How I iterated

1. **Back squat.** In the first pass the plate had a 22-unit radius (true to
   a 45 cm plate). It covered the head and the whole upper body, the hands
   didn't show, and the elbow sat in front of the chest, so it looked like
   the figure was holding something to its chest. I cut the default plate
   radius to 17 and drew the arm as a *projected* arm: the elbow tucks under
   the bar and the forearm runs up to it, the way an abducted arm looks from
   the side. I also dropped the rack from the sample. At 160 px its two thin
   posts read as a doorframe and took ~35% of the width, which shrank the
   figure.
2. **Leg extension.** In v1 the lever arm sat behind the leg and you could
   hardly see it, so the roller pad seemed to float. I moved it in front of
   the leg as a thin grey bar from the knee pivot to the pad. That made it
   read as one machine part rotating about the knee.
3. **Glute bridge.** With the arms at the IK target they sank 8 units into
   the floor (the validator caught it), so I set the arms to lie along the
   floor. Head angles in the presets were adjusted so the head rests on the
   floor instead of slightly in it. I added `renderPair(…, { layout: 'auto' })`,
   which stacks wide floor poses vertically so they stay large on a phone.

## Current assessment

### Barbell back squat: reads correctly
- **Load:** the orange plate on the upper back is the first thing you see,
  and it's clearly a weight on the shoulders. Its position (behind the neck,
  over mid-foot at the bottom) is right.
- **What moves:** hips go back and down, knees go forward, torso leans about
  45°, and heels stay put (anchored at the same point in both frames). The
  two frames share one scale, so the drop in height is obvious.
- **Facing:** the nose bump, eye and toes all point right. There's no
  ambiguity.
- **Weak:** the bar is end-on, so the plate is the only cue that this is a
  *barbell*. A viewer who has never seen a barbell might read it as "a disc
  on the back". The hands are mostly hidden behind the plate, and both legs
  overlap, so stance width can't be shown. The white halo where the near
  thigh crosses the torso looks a little like a belt line, but it doesn't
  mislead.

### Seated leg extension (machine): reads correctly
- **Setup:** the seat, slightly reclined backrest, side handle, weight stack
  and roller pad on the front of the lower shin together read as a gym
  machine. The figure is clearly seated and holding on.
- **What moves:** only the lower leg rotates up to straight, and the pad and
  lever go with it about the knee pivot. Thigh, torso and arms are identical
  in both frames, which correctly says "only the knee moves".
- **Load:** the resistance point is the pad on the shin. The weight stack
  adds context. It isn't connected to the lever by a cable (simplification).
- **Weak:** the hand on the handle is small and partly hidden by the seat.
  At 160 px the stack is small but still recognisable.

### Mini-band glute bridge: reads correctly, with one weaker cue
- **Body position:** lying on the back on a mat (light purple strip), knees
  bent, feet flat, head on the floor with the face up. Clear.
- **What moves:** the hips lift until shoulders, hips and knees form a
  straight line. Shoulders and feet stay fixed. Clear in both row and
  stacked layouts.
- **Band:** the magenta cuff just above the knees is visible and in the
  same place in both frames. **Weak:** in side view both knees overlap, so
  the band looks like a cuff around one thigh. Without the exercise name, a
  viewer could mistake it for a knee sleeve. A front view, or the alt text
  ("band just above the knees"), is needed to show that it loops both legs.
- **Weak:** in the row layout at 340 px the figures are short (the pose is
  about 2:1 wide). Use `layout: 'auto'` / `'column'` for floor exercises.

## Known limits of the engine (for authors and reviewers)
- **2D only, two views.** Side view handles sagittal movements well (squats,
  hinges, presses, curls, rows, lunges, bridges, machine work). Front view
  supports frontal-plane movements: lateral raise, jacks, overhead press,
  band walks, side bends. It can't show flexion toward the viewer, and
  segments never foreshorten.
- **No rotation or twisting movements** (Russian twists, wood-chops,
  rotational throws, thoracic rotations). They can only be approximated by
  showing the start and end of the arm path in front view. Use a YouTube
  link or text cues for those.
- **Abducted arms in side view** (back-squat grip, wide pulldown, flyes) must
  be authored as `projected: true` arms. Fixed arm lengths make the elbow
  position a stylised approximation.
- **Symmetric limbs overlap.** Stance width, grip width and which knee a band
  is on can't be read in side view.
- **Props are simplified:** the barbell and lat bar are end-on discs/dots in
  side view, machines are generic frames, and the cable doesn't route
  through the stack.
- **Movement path** is shown only as two stills. `interpolatePose` blends
  angles linearly, which works for simple hinges/levers. Movements whose
  path isn't a straight blend (e.g. kipping, Olympic lifts) need
  intermediate keyframes, which schema v1 doesn't have.
