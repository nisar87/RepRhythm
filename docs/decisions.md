# RepRhythm decisions log

Product baseline: `RepRhythm_Requirements_and_Implementation_Plan_v0.2.md` (owner's document).
This log records where the implementation deliberately differs or fills gaps.

| # | Decision | Why |
|---|---|---|
| D-01 | **No Firebase.** Sign-in is a RepRhythm account number (20 digits, 19 random + Damm check digit), stored only as HMAC-SHA256 with a server pepper. Devices hold a long-lived random session token (hashed in D1). | Owner requirement: the number is the only credential. Removes the Firebase dependency entirely (billing stays disabled by construction). |
| D-02 | Cloudflare Worker serves the PWA (static assets) and `/v1` API from one origin; D1 is the system of record. | v0.2 §8. Same origin avoids CORS and auth-domain problems. |
| D-03 | Exercise visuals are generated SVG mannequins from pose data (`packages/mannequin`). No third-party images. | Rights-clean, consistent, tiny, offline-friendly; motion loops by interpolating checked poses. Free Exercise DB images have unclear rights (its README), so only its public-domain JSON text is imported. |
| D-04 | Catalog lives in D1 with review states; a phone-friendly Review tab handles approval; snapshots are exported to `content/` for versioning. | The reviewer works on a phone, not in pull requests. D1 indexed queries keep per-request CPU within Workers Free. |
| D-05 | Claude writes multi-week programs; scheduler, session builder, swaps, shortening, home/gym and progression are deterministic code. | v0.2 §6, AI-01. Routine use makes zero Claude calls. |
| D-06 | Restriction filtering, compatible swaps and "this hurts" (stop/replace) are in M1. Specific medical or exertion thresholds stay pending review; the straining restriction is applied as a hard filter on reviewed demand tags. | Owner instruction. |
| D-07 | Staging data lives in Cloudflare's default location; the production data region is confirmed with the owner before creation. | Owner is in Pakistan; no EU assumption. |
| D-08 | Dev-time Claude calls go through an admin-only, staging-only Worker route because Anthropic keys cannot be stored as cloud-session network secrets. | Keeps the key in Cloudflare Worker secrets only. |

## D-09 — 6-digit account numbers (owner's choice)
The owner chose 6-digit numbers over 20-digit or 6-character letter codes for easier typing. To compensate:
guessable patterns are never issued; numbers are stored as HMAC (`rr-account-v2`); wrong guesses are capped
at 5 per IP and 30 globally per hour; phones already signed in are unaffected by the cap. Known trade-off:
someone guessing on purpose can block new-phone sign-ins for an hour, and with many users a slow guessing
attack could eventually hit an account. Revisit if the pilot grows beyond a small invited group.

## D-10 — Training doses follow published guidance
Template defaults (`packages/planning/src/templates.ts`, `templates-v2`) are checked by `test/volume.test.ts`
against the ACSM 2026 resistance-training position stand: every major muscle trained at least twice a week,
about 10 weekly sets per muscle for hypertrophy (indirect sets count half), and 2–3 sets of heavier work for
strength. Main lifts use 6–10 reps with ~2–3 min rest; accessories 10–15 reps with 60–90 s; sets stop about
1–3 reps short of failure (ACSM found training to failure is not needed for most adults). Gym plans of 4+ days
meet the floors; 2–3 day plans and home-only plans trade some volume for the time and kit available.
`scripts/volume-audit.ts` prints the weekly sets and frequency per muscle for every template.
Claude-written programs must pass the same validator; exercises still come only from the reviewed catalog.

## D-11 — Nutrition targets are deterministic and optional
Daily calories and macros come from a fixed, documented method (`nutrition-v1`, see `docs/nutrition.md`). That
means Mifflin-St Jeor plus an activity factor plus training METs, then a goal adjustment, with protein,
fat and carbohydrate rules taken from published position stands. No Claude call is made. Without height,
weight, the equation input and daily activity, targets are unavailable and training is unaffected. These
inputs are outside the program signature, so changing them never replans. Each distinct result is
snapshotted for later explanation.

## D-12 — Reminders: opt-in Web Push, generic text, sent at most once a day
Reminders are off by default. They use standard Web Push (VAPID; the key is a Worker secret) written on
WebCrypto, so they need no third-party service and no paid tier. A 15-minute cron:
- claims each account's day once;
- drops reminders more than 90 minutes late;
- re-checks today's real state before sending, so nothing goes out on rest days or after the workout is done;
- sends the missed-sessions follow-up only once, when two planned workouts in a row are missed.

Lock-screen text never mentions goals, health, body or calories. On iPhone, the app must first be added
to the Home Screen (iOS 16.4+). Delivery to real phones is still to be confirmed on the pilot devices.

## D-13 — Feedback is free text only
The feedback form sends only what the person types, plus which tab it came from. Admins see the sender
only when the person ticks "OK to contact me". The limit is 10 per day. Feedback is exported with the
person's data and deleted with their account.

## D-14 — Body measurements are a private log, not an input
Weight and waist (PRG-01) are kept per local day in `body_logs`, shown as small trends in History, and
included in export and deletion. Logging a weight does not change nutrition targets or the plan; the
Nutrition tab's own inputs do that, so a single weigh-in never silently re-plans anything (D-11).

## D-15 — Runtime coverage gaps hold no personal data
When a planned movement can't be filled, the builder emits a gap event; the worker stores only a coarse
key: setting, kit category (e.g. "mini_band"), role, movement, main muscle, 15-minute time band and an
experience bucket, plus the generic cause ("restriction", never the code). Hidden exercises are not gaps.
Gaps are recorded when a workout starts or the place changes, so opening the app doesn't inflate counts.
Lifecycle: open → queued → draft_created → reviewed → resolved, or rejected/snoozed; a resolved gap
reopens only after a catalog change, a snoozed one after 30 days. Queued gaps feed
`draft-gaps --runtime`, which first lists existing records that already cover the gap (review those
instead) and otherwise asks Claude for drafts; drafts are never prescribable until reviewed.

## D-16 — Workout energy is a rounded range
PRG-02 shows `≈ low–high kcal` in History for sessions with recorded sets, from body weight × time ×
3.5–5 METs (Compendium 2024, resistance training including rest), using start-to-finish time when known
or the planned time otherwise. It is labelled an estimate and never added to the daily calorie target.

## D-17 — Exercise illustrations are authored as data
Each starter exercise has a start/finish pose file in `packages/mannequin/catalog-poses/<id>.ts`,
validated (joint ranges, floor contact, props) and rendered for a visual check with
`tsx catalog-poses/tool.ts render <id>`. `tool.ts apply` writes only `media.pose` into the catalog JSON,
leaving reviewed fields untouched; a test keeps every file valid and in sync with the catalog (129/129).
The renderer can shorten a limb that points at the viewer (`foreshorten`, `foreshortenLower`), cuff one
leg (`near_ankle` etc.), and measures front-view hip/shoulder ranges from the torso, so side-lying and
seated-abduction moves can be drawn. Remaining 2-D limits: flyes and other sideways arm sweeps are
projections; barbell/EZ/lat bars look alike end-on; Smith, trap bar, landmine, preacher and cardio
machines are drawn from generic parts; clamshell and seated band abduction show only a small opening.
Poses ship with `motionChecked: false` and are part of review.

## D-18 — One plan revision, approved exercises only
Today, the weekly view and "Why this plan?" all read the program from `ensureTemplateProgram`, which
rebuilds when the inputs or template version change or when the plan names an exercise that is no longer
approved. Before this, Today read the stored revision while Why rebuilt it, so they could show different
revisions. Priorities are capped at two by `priorityAreas()`, which the builder, the explanation and the
wizard all share; the explanation's sentences are derived from the chart rows, so they cannot disagree.
Workouts, starter plans, personalised plans and swaps use only prescribable records (approved, with
media), checked by record id, never by display name. The staging-only "allow unreviewed" preview flag is
gone: until the owner approves exercises in Review, Today shows "No workout yet" with a link to Review.
Review shows each record's id and version under its name.

## D-19 — Up to three priority areas
`MAX_PRIORITIES` is 3, shared by the wizard, the planner and "Why this plan?". The planner hands out
priority extras one movement per area per round (at most two sessions each round), counts work that
trains several chosen areas toward all of them, respects the per-session limits (10 exercises, 28 sets),
moves extras to another day when an area's own days are full, and falls back to an extra set on an
existing exercise. When a session runs over time it drops priority extras (largest surplus first) before
taking any major muscle or chosen area below its balanced dose. `scripts/priority-audit.ts` checks every
1-, 2- and 3-area combination across 2–6 days, 30–90 min, gym and mini-band home: no invalid plans, and
no major muscle loses sessions. At 60+ min in the gym every chosen area is raised in all but 17 of 3,024
three-area cases; at 45 min about a fifth cannot all fit, and Why says so. With mini loop bands only, back
cannot be raised (no row or pulldown is possible with that kit).

## D-20 — Starter batch 1 is reviewed record by record
`content/catalog/reviews/starter-batch-1.mjs` lists the 67 records that cover a balanced gym week
(2–6 days, every level), a beginner mini-band home week, every priority choice, and one approved swap for
each prescribed exercise where the catalog has one (`packages/planning/scripts/starter-batch.ts`). Each was
read in full; 24 were edited (mostly added demand tags, which only make restriction filtering stricter)
and became version 2; "duplicate" flags name imported records, which are never prescribed, and were
dismissed with a note. `apply-review.mjs` makes the same edits in the repo and through the Review API, then
approves each record with its notes.

## D-21 — Weekly sets count a set in full only for the muscle the movement trains
Catalog records list every hard-working muscle as primary (a dumbbell press: chest, triceps, front delts),
and coverage counted each of them as a full set, so one press set appeared in Chest, Shoulders and Arms.
A six-day Chest + Shoulders + Arms plan showed 45 shoulder and 48 arm sets; 21 of the shoulder sets and 21
of the arm sets were chest and shoulder presses. Now a set counts 1 for the muscles its movement pattern is
built to train (`muscleContribution` in `packages/planning/src/priority.ts`: press → chest, overhead press →
front delts, row → upper back and lats, curl → biceps) and 0.5 for helpers, the fractional counting that best
predicted growth in the weekly-volume meta-regressions (Pelland et al. 2024). Exercises tagged with two
movements (close-grip push-up) count in full for both. Sessions still count where a muscle is a listed primary.
The chart shows the full-count sets; Arms and Shoulders also show their muscles (they never share a set, so
the parts add up), and the priority line states the helper work at half.

The priority planner charges every placed set at its real count (it charged 2 for 3-set accessories),
sizes the budget from the corrected count, lets an area's muscles take turns starting with the one a
balanced week trains least, adds a whole exercise only when the budget covers it, and places work only where
the session's estimated time still fits. Other muscles never lose sets to a priority. In short sessions
(45 min) that can leave a priority unraised; "Why this plan?" then says time is the limit.
`packages/planning/scripts/trace-volume.ts` traces any plan to its prescriptions.

## D-22 — Short sessions stay balanced; the user picks which priority gets the room
A priority never takes sets from the rest of the body, even when sessions are short (owner decision,
2026-12-20). When full sessions keep a priority at or near its balanced dose, "Why this plan?" names it
("No time for more Shoulders and Arms") and, with more than one priority, offers "Put … first". That moves
the area to the front of the stored focus (`POST /v1/me/profile/priority-first`); the first priority gets
session room first, so the plan is rebuilt with that area raised. Focus order is now part of the plan
signature. Indirect work is shown as "+N estimated indirect sets", apart from the direct sets in the chart.

## D-23 Muscle overlay (2026-12-20)
Exercise illustrations in the player and on Today's card paint the lift's main muscles red, with a "Targets: …" text label so the cue never relies on colour alone. Main muscles are the reviewed primary targets that are prime movers for the lift's pattern (the weight-1 muscles of D-21): a dumbbell press shows Chest, not Chest + Triceps + Front delts. The value is stored on each workout item (`mainTargets`); older saved workouts fall back to their primary targets. Small thumbnails stay unpainted.

## D-24 Claude designs the program; the app validates and activates it (2026-12-20)
- Claude Code owns program generation; Codex owns catalog coverage and assets (docs/codex-handoff.md).
- Request to Claude (prompt program-v4): goals, the first three priorities, schedule, experience, session time, restriction codes, equipment ids per place, a compact training summary, the reviewed template, per-muscle dose targets computed with the app's counting rule, the approved-and-eligible exercise shortlist (ids, patterns, roles, countsFor muscles, kit, load type), and the reviewed training guidance (packages/planning/src/guidance.ts, versioned, each rule sourced). No names, numbers, dates, notes or measurements.
- Claude returns ids, sets, reps, effort/RIR, rest, progression rule per item, block length, lighter week, a one-line summary and a rationale: one entry per meaningful difference from the template, citing guidance rule ids. Names, cues and illustrations always come from the catalog.
- The app validates (schema, approved ids, eligibility, time, restrictions) and applies the same quality gate as templates (priority dose, twice-weekly coverage, dose ceiling). One repair turn with the exact problems; if it still fails, the starter plan stays and the status says why. Only the first three priorities count, everywhere.
- Status is real (GET /me/programs/status): personal / designing / starter (with reason and Try again) instead of a fixed "personalising" label. Today starts one design when none exists for the current plan inputs (first plan, or goals, priorities, experience, day count or session length changed). Shortening, swapping, moving a weekday, place or kit changes reuse the saved program.
- A template version bump rebuilds only template plans; a saved Claude plan stays until its inputs change or one of its exercises leaves the approved catalog.
- Why the owner's account showed "Starter plan · personalising": the label was printed for every template plan, whatever was happening. No design request was ever recorded for the account (D1 \`generation_requests\` had none). The setup-time request on 19 Dec most likely ran before the Worker had a Claude key, which records nothing, and nothing ever asked again: four later template rebuilds (template versions 2–4, profile edits) did not trigger a design.

## D-25 Return from a break (2026-12-20)
PLN-09 asks the plan to adapt after a break without doubling up. Strength holds for about three
weeks without training and falls after that (Bosquet et al. 2013, Scand J Med Sci Sports,
detraining meta-analysis). So the next-load suggestion, per exercise, uses the days since that
exercise was last logged:
- under 21 days: normal progression;
- 21–55 days: no increase on the first session back ("same as last time");
- 56 days or more: about 10% lighter, rounded to the exercise's increment (bands: same band,
  stop 2–3 reps short).
Missed sessions are never doubled; the slot sequence simply continues (scheduler). The rule only
lowers or holds a suggestion and the person can always change the load.

## D-26 Rest timer extras are opt-in (2026-12-20)
WRK-02 asks for a quiet timer that starts on user action. Two settings go beyond that and both
are off by default: starting the rest timer automatically after a logged set, and a short
vibration when it reaches zero. No sound plays in either case.

## D-27 Blocks repeat (2026-12-20)
Spec §6 rule 7. After the last (lighter) week a new block starts at week 1 with the same plan;
loads keep building from history. In the first week of a new block Today shows how many sessions
the last block had. A new design is still only made when its inputs change or the person asks
(D-24); nobody is left on a lighter week.

## D-28 Approved catalog releases live in the repo (2026-12-20)
D-04 promised snapshots. `content/releases/catalog-r<revision>.json` holds every approved record a
database serves, with a digest. A new environment is seeded from the latest release; an earlier
release with `--replace` rolls back. CI fails when a release is invalid or a P0 coverage
scenario fails on the latest release.

## D-29 · One time zone
The profile zone is the only source for "today" (start, record, corrections, reminders, history cutoffs). The phone reports its zone on every Today load and the profile follows it, without a revision bump (the zone is not a plan input). The next reminder is re-timed. Settings shows the zone.

## D-30 · Account safety
Deleting the account needs the account number (5 tries an hour). Device sessions end after 180 days unused; "Sign out other phones" is in Settings; signed-out sessions are pruned after 30 days. The export includes day changes, plan-design attempts (status only) and signed-in phones, never tokens or push endpoints.

## D-31 · Reminders
Training days only, at most one a day, a missed-sessions note once. Quiet period 22:00–05:00: those times are refused and never sent. Offered once on Today after setup; off until turned on.

## D-32 · Schedule check-in
After three full weeks of training fewer days than planned every week (or on other weekdays), Today suggests a matching schedule. Nothing changes until "Change" is tapped; "Keep" hides that suggestion on the phone. A week with no training is a break, not a mismatch.

## D-33 · Limits are applied at once
Settings saves profile, equipment and limits in one request. A new limit rebuilds the unstarted exercises of an active workout; done exercises stay. Tag-based limits trust only reviewed demand tags (every released record has them; the release check enforces it).

## D-34 · Starting without signal
Start works offline from the cached plan with a phone-made workout id. The start is sent before its sets; if another phone started the day first, queued sets move to that workout.

## D-35 · Cardio follows the starting point
With a fat-loss goal, the cardio dose follows the person's own starting-point choice. Lean, slim, unsure or unanswered: 10 min per session and an hour a week (as before). Muscle + some fat or average: 20 min per session and about 90 min a week. Some extra weight: 25 min per session, low-impact only (the "No jumping" filter), and about 150 min a week (ACSM: 150–250 min a week for modest loss; Donnelly et al. 2009). When a session runs over its time, cardio shrinks 5 min at a time down to 10 min before anything else is cut, and it never takes sets from lifting. Rest-day walks (30 min, one per rest day) cover what is left, and Why says so from the saved plan. Claude receives the minutes and whether cardio must be low-impact, never the body-shape choice; a plan with high-impact cardio for that dose fails the quality check. Only a dose above the old default is a plan input, so existing plans are not rebuilt.

## D-36 · Pre-decided swaps and progression
Claude makes the common in-workout decisions ahead of time, during development, and the app ships them as a fixed pack (`packages/planning/src/decisions.generated.ts`); routine flows still make no Claude call (A15). Two tables:
- **Swaps.** For gym and home separately, Claude ranks up to 10 replacements for every approved exercise usable there, with no limit, from a pre-filtered pool, each with a fit (close, good, acceptable), a one-line reason and the guidance rules behind it (G-SWAP, G-ROM, G-STABLE, G-BANDS…), asking for a spread of equipment because the app later drops what someone doesn't own. Limits that change which option is best get their own lists. High blood pressure and avoid heavy straining re-check the reviewed no-limit list for that limit (several exercises per call). Pain or injury is ranked from its own pool, because a pain report blocks the exercise's whole similarity group: the pool leaves out that group and anything that can't fill one of the exercise's roles, so every option it lists can show. Limits that only rule exercises out (no jumping, no floor work) and blood sugar use the no-limit list. At runtime the app tries the person's ranked limits, most limiting first, then no limit, keeps the choices they can do today (equipment, every limit, same kind of role) and shows the reason under each option. If none fits, the earlier rule-based list is used.
- **Progression.** For every load type × situation (too hard twice, below range twice, stalled for 3 sessions, top of range but too hard, top of range, below range, easy twice, in range) × experience × main lift or accessory × caution (none; strain for high blood pressure or avoid straining; pain), 1,152 scenarios, Claude picks one allowed action (e.g. add the smallest load step, hold, reduce 5–10 %, next band, add 1–2 reps, slow the tempo) and writes the note. The app computes the actual load from the person's history and equipment step. Guidance added: G-PROG (Plotkin 2022), G-AUTO (Helms 2016; Zourdos 2016), G-STALL, G-SWAP (Kassiano 2022; Fonseca 2014), G-STABLE (Haugen 2023), G-ROM (Schoenfeld & Grgic 2020).
Each decision is made by one call and checked by a second, independent review call, then by `checkPack` (known ids, allowed actions and amounts, text lengths, known evidence ids); a test fails the build if the pack is invalid for its catalog release or misses a scenario. Only catalog data, restriction codes and guidance are sent; nothing about a person. The weekly plan design stays a live Claude call (D-10).
Status (2026-12-21): complete. Progression 1,152/1,152 (Claude API, each independently reviewed). Swaps 585 lists over all 8 contexts: 126 from the Claude API build; 459 written in a Claude Code session when API credit ran out, each checked by a separate reviewer agent and the same automated checks (`decisions prep`/`check`/`ingest`). Every choice shares a main muscle with the exercise it replaces. Future rebuilds can use `--batch` (Message Batches, half price, cached guidance) with `--budget <dollars>`.

Pain lists redone (2026-12-21, catalog r210). Pilot testing found a pain report on Flat Dumbbell Bench Press left only Push-Up: the old pain lists named the blocked variants, and no supported chest press was approved. Review batch 6 approved Machine Chest Press and Machine Incline Chest Press; all 158 pain lists and the gym chest-press lists (no limit, high blood pressure, avoid straining) were rewritten in-session, each checked by a separate reviewer agent. Tests now require that no pain list names a blocked variant and that every main lift keeps at least two reasoned options after a pain report (full kit). A second pass made the lists hold up in common kits, not only a full one (machine gym, free-weight gym, home dumbbells and bench, home bands): a test now requires two reasoned options for every main lift in each, apart from 15 listed catalog gaps where every sound option is a blocked variant or needs kit the setup lacks (seated dumbbell shoulder presses without a shoulder press machine, dumbbell rows at home, bodyweight squats in a free-weight gym, push-ups and band overhead presses with bands only). Closing those needs new approved exercises (e.g. a band chest press, dumbbell floor press, landmine press), not longer lists. Accessories with no option after a pain report: calf raises, lateral raises, cardio circuits and step jack.

Gap exercises approved (2026-12-21, catalog r217). Review batch 7 approved five exercises to close those gaps: Half-Kneeling Cable Shoulder Press, Low-Cable Squat, Low-Cable Chair Squat, Standing Long-Band Chest Press and Dumbbell Floor Press. Every list whose candidates include one of them was dropped (`decisions refresh`) and rewritten in-session from its reviewed version, each checked by a separate reviewer agent. Kept rules: after pain on an overhead press, flat chest presses are not offered (the incline press is); after pain on a cable squat, the near-identical goblet squat is not offered. This closed the six gym gaps (seated dumbbell shoulder presses in both gym kits, bodyweight squats in a free-weight gym); the kit test now also fails when a listed gap has been closed. Pain on a push-up with bands only now gets the band chest press, up from nothing, but every push-up variant is blocked, so it stays one option. Gaps that remain because no second sound option exists in that kit: push-ups and band overhead presses with bands only, seated dumbbell shoulder presses at home (incline press only), and one-arm/incline dumbbell rows at home.

Every draft reviewed (2026-12-21, catalog r327). Six reviewer agents checked the 108 remaining drafts field by field (targets, roles, equipment, level, execution, demand tags, group, swaps, text); 107 were approved with fixes and one rejected as a duplicate of Goblet Squat. A final pass made similarity groups consistent: a group holds the close variants a pain report should block together, whatever the implement (band, cable and kettlebell versions join their dumbbell or machine group; a different position, support or loading profile keeps its own group). Two new records close the last home pain gaps: High-Incline Dumbbell Press and Split-Stance Long-Band Incline Press, both outside the overhead-press groups. Review batch 8 approved all 109 on staging (228 approved in all), and every swap list was redone from its reviewed version with a separate reviewer per file. Pack `catalog-r327+decisions-v4+2026-12-21` holds 1246 swap lists. The kit test confirms seven of the nine home gaps closed (dumbbell rows and seated dumbbell presses at home; push-ups with bands only). Two remain: with bands only, a pain report on a band overhead press leaves one sound press (the band incline press), because the other band presses are blocked variants. Accessories with few or no options after a pain report or under a limit: the new calf raises, single-arm machine lateral raise, shrugs, kettlebell curls and the adduction moves.

Batch 9 (2026-12-21, catalog r333, 231 approved). Three new records and one revision close the last kit gaps. Half-Kneeling Long-Band Angled Press is a one-arm press that ends in front of the head, outside the overhead-press groups, so after pain on a band overhead press a bands-only kit still has two sound presses. Seated Dumbbell Calf Raise joins a new seated (bent-knee) calf group with Seated Calf Raise Machine (revised to v2), split from the straight-knee raises so a pain report on one still leaves the other. Side-Lying Dumbbell Lateral Raise loads the shoulder hardest near the bottom, unlike a standing raise, so lateral-raise pain keeps an option. The band pulldown list adds a light two-dumbbell bent-over row as acceptable, for kits with bands and dumbbells but no bench or anchor. Every swap list that touches these exercises was redone (271 lists), each file reviewed by a separate agent, then the blood-pressure and avoid-straining lists built from them. Pack `catalog-r333+decisions-v4+2026-12-21` holds 1270 swap lists, and the kit test now has no known gaps. Still thin by design: shrugs, kettlebell curls and adduction keep one to three options, because the sound alternatives already exist and near-duplicates would only pad the list.

Batches 10 and 11 (2026-12-21, catalog r352, 233 approved), from the independent QA audit. Seven dumbbell-only exercises were tagged gym-only, so home workouts with dumbbells were thin: Dumbbell Curl, Hammer Curl, Lateral Raise, Rear-Delt Fly, Reverse Lunge, Walking Lunge and Farmer's Carry now count for home too (walking lunge and carry keep needs_space). A home kit of dumbbells and a chair with a no-floor limit still had no press and no triceps work, and the catalog had no dumbbell triceps extension at all, so two records were added after independent review: Standing Dumbbell Shoulder Press (tagged heavy_bracing and breath_hold_risk, so blood-pressure and straining limits keep the seated and machine presses) and Dumbbell Overhead Triceps Extension. Long-Band Overhead Triceps Extension moved to the same pain group as the cable and dumbbell versions. Every swap list these touch was redone, each file written by one agent and reviewed by another; the reviews cut options that train a different main muscle, then the pack test showed that in dumbbell-only and bands-only kits that left some main lifts with one pain option, so the sound fallbacks (a second hip hinge for bridges, a Bulgarian split squat for squats, the incline dumbbell press for overhead presses) were restored as acceptable. Pack `catalog-r352+decisions-v4+2026-12-21` holds 1308 swap lists. Separately, a template movement that no exercise in the kit can fill is now recorded on the program (`omitted`) and listed in the day's notes ("Not possible with this kit"), never dropped silently.

## D-37 · This week on Progress
Progress shows the current week (Monday to today, local): working sets per main muscle against the plan's weekly sets, plus sessions done and left. Sets count exactly as on the finish card (main muscles of the exercise actually done, swaps included, warm-ups, cardio and unlogged sets left out); the plan side is the program's direct weekly sets for the major muscles and the person's priority areas. A missed day is not owed: the next session continues the plan sequence, so nothing doubles up (PLN-09). Read only; no Claude call.

## D-38 · Owner-delegated calls (2026-12-21)

The owner asked that every product decision be made by the builder and checked by testers in a real browser. Calls made:
- Claude fat-loss plans get the person's real cardio dose. Claude is still told one shared dose, so the body-shape answer never leaves the Worker, and the saved plan is then set to the same minutes a starter plan would give (25, 20 or 10). Before, extra-weight Claude plans stayed at 20.
- Restriction codes stay in Claude requests: without them Claude can't avoid unsafe exercises, and codes say nothing about who the person is. Names, notes, numbers and body shape stay out.
- Catalog approval by separate author and reviewer agents, with every record checked against the spec rules, stays the process. A person can still review any batch in the Review screen.
- The workout preview shows the 5-minute warm-up its time estimate already counted: easy cardio, then one or two light sets of the first lift.
- Not built, on purpose: a years-trained input (the planner uses experience level, so it would change nothing); disabling an account (a new number already signs out every device and stops reminders); signing in again before export (an invite-only app on the person's own phone).


## D-39 Exercises rotate between blocks (2026-12-22)
Supersedes the "same plan" part of D-27. Growth is driven by progressive overload; variation adds
regional growth and keeps training engaging, but changing too often costs strength (Kassiano et
al. 2022 systematic review; Fonseca et al. 2014; Baz-Valle et al. 2019; G-ANCHOR). So, at each new
block: accessories change every block, secondary lifts every 2 blocks, main lifts every 3, and a
main or secondary lift that stalled (three sessions, no progress) changes at the next block
instead of waiting. Beginners rotate half as often. Replacements come only from the pre-decided,
research-ranked swap choices rated close or good (or the reviewed rule fallback), filtered by
equipment, limits, pain reports and hidden exercises: the same pool a manual swap offers, so no
Claude call. A variant never loads less than the planned exercise (barbell squat can become leg
press, never goblet squat); bodyweight and band work only rotates to another movement family (no
knee or incline push-up "variation"); once a home lift moves up to a loaded version it never steps
back. Variant pools are built for the whole program at once, main lifts first, so two items never rotate into the same exercise and an alternative is never one the plan already uses on another day; a heavy main lift only rotates to another exercise that can anchor a session (leg press to hack squat, never goblet squat). Rotation is derived from the block number and history, so a block is stable and nothing is
stored. Today's block review, the workout ("New this block"), the preview and Why this plan? all
name the changes.

## D-40 Goal-specific dosing and balanced full-body weeks (templates-v6)

Checked against a blind comparison: independent coach plans for 20 profiles and the research rubric (`docs/research/plan-rubric.md`, `docs/research/compare/`). Agreement before the change was 71/100; the gaps were consistent:

- **Strength** used near-hypertrophy reps (5–8 and 8–12). Non-novice strength now: main lift 4×4–6 (experienced 5×3–5, rest 3½–4 min), primary 3×5–8, secondary 3×8–10, accessories 2×10–12, all at about 2 reps in reserve. Novices still learn the lifts at 8–12 (ACSM 2009). Evidence: Lopez 2021, Currier 2023, ACSM 2026.
- **General fitness** (maintenance) had sessions of 16–20 sets with accessories at 1 rep in reserve. Secondary and accessory work is now 2 sets at 2 reps in reserve; 4–10 weekly sets keeps strength and size (Bickel 2011, Spiering 2021).
- **Full-body weeks** trained quads lightly and glutes past the caution line, with more pushing than pulling. Full body C now opens with a squat-pattern lift instead of a hip thrust (the hip thrust stays on day A), and day B's chest fly is a rear-delt pull.
- **Fat-loss cardio** aims rise to at least the WHO 2020 minimum of 150 min a week (180 moderate, 200 low-impact for extra weight); session cardio is unchanged and rest-day walks close the gap, lengthening up to an hour when rest days are few.

Template plans rebuild to v6 on next open, keeping their start date and block position.

## D-41 Compound-first non-hypertrophy weeks, specialisation and standard splits (templates-v7)

Re-checked against the same 20-profile blind comparison (two independent coaches, who agree with each other 94/100). Agreement before this change was 79/82; after it, 87/89.5. No profile goes below a research minimum.

- **Fat loss, general fitness and strength** without a muscle-gain goal: sessions are built from compound lifts, with no curls, pushdowns or lateral raises (ACSM: multi-joint work for each major muscle is enough when growth is not the goal). Strength keeps triceps work because it carries the lockout of every press. A focus area still adds its own work.
- **Specialisation:** with focus areas (muscle gain, not beginners), non-focus secondary and accessory work drops one set (never below 2). The freed time goes to the focus work. Other muscles keep their twice-weekly work at no less than two thirds of a balanced dose, about double the third that maintains muscle (Bickel 2011). Why says the other muscles get "a set less here and there" to make room.
- **Isolation at most twice a week:** a third weekly lateral raise, curl, pushdown or rear-delt fly makes way. Two sessions a week gets most of the frequency benefit (Schoenfeld 2016).
- **Four days is upper/lower at every level**, beginners included (ACSM progression models). **Six days** is upper/lower plus push/pull/legs plus a second upper day: upper muscles three times, legs twice, as push/pull/legs twice would. The old version had three leg days and only two chest days.
- **Strength at four days** has its own upper/lower week built around the barbell squat, bench press, deadlift and overhead press, each heavy once a week, with rows on both upper days (specificity; NSCA). The muscle-building template used to give a strength plan a hip-thrust and machine-row main lift.
- **Weekly ceiling per muscle:** past about 22 direct sets a week (16 for beginners, 18 returning) extra sets add little and cost recovery (Schoenfeld 2017; Pelland 2026). Above it, sets come off accessories aimed at that muscle first, never below 2 sets and never from another muscle's main work; focus muscles may go 3 higher. Glutes are left out because squats, hinges and lunges drive them.
- **Measurement fix:** the planning tests read approved ids only in single quotes, so the 109 batch-8 records (approved in release r352) counted as drafts. The tests now see exactly the 233 live approvals, and the coach comparison was re-run on the real catalog: 87.5 / 89.5 (coach pair 94).
- **No pulling equipment at home** (bodyweight only): a pull slot falls back to a prone upper-back raise instead of being dropped, so the back is still trained each week.
- **Home with dumbbells:** the upper/lower and push/pull/legs home options now list dumbbell presses, rows, Romanian deadlifts and curls first, and pull-ups or chin-ups when there is a bar. Bodyweight and band moves follow for other kits.

Template plans rebuild to v7 on next open, keeping their start date and block position.

## D-42 Reviewed plan library (2026-12-22)

**Decision:** personal plans come from a reviewed library first, the API last.
- **The scenarios:** a covering set of generic scenarios. Every goal × experience × days, with session time, kit, limits and priority areas rotated so pairs of choices are covered, then every kit × limit. 115 in all; no person's data is involved.
- **The brief:** each scenario gets exactly the brief the live plan designer gets (`composeRequest`): research guidance, dose targets, the reviewed template, and only the approved exercises that fit that kit and those limits.
- **The coaches:** in-session agents acting as a senior strength coach and a sports-medicine physician design each plan.
- **The gate:** each answer must pass the same checks as a live answer (`planGate`): schema, approved and eligible exercises, time, the dose targets (priorities get real extra work, nothing loses coverage, nothing over the ceiling) and low-impact cardio when needed. Only passing plans are bundled (`library.generated.ts`).
- **In the app:** when a person's choices match a scenario and they have at least its kit, the stored plan is checked again for their own kit and limits; the other place's exercises are filled in by the reviewed swap order. If it passes, it becomes their plan, with no API call. Otherwise the existing path runs (API if configured, else the rule plan).
- **Rule tuning:** coach-vs-rule differences across the library show which rules to change; rule plans that fail the gate are listed by `plan-library.ts rules`.

**Why:** the API budget is small and every call costs money. A reviewed, research-checked library plus rules tuned on it lets most people get a designed plan with zero calls. It can't hold every combination, so the rules stay the general answer.

**Addendum (2026-12-22): sessions that repeat count every time.** Sessions run in turn on each chosen day. When there are more days than sessions, some run twice in a week, and every weekly dose check (template caps, the plan gate, Why, week progress, the library check) now counts each run (`sessionRepeats`). This showed that a beginner choosing 5–6 days, who got 3 full-body sessions in rotation, was really doing full body 5–6 times a week, with weekly sets well over the beginner ceiling that the old count hid. Beginners on 5–6 days now alternate upper and lower days (the 4-session upper/lower plan in rotation), so each muscle is trained 2–3 times a week within the ceiling. Coaches writing the library plans made the same choice for beginners on 6 days.

**Addendum (2026-12-22): ceilings hold when sessions repeat.** With repeats counted, a kit that can fill only leg sessions (bodyweight, no floor work, 5 days) showed legs 5 times a week, and the gate then asked for even more. The weekly trim now covers glutes (ceiling +6) and may cut a repeating session's exercise to one set, and no gate target (priority +30%) asks for more than the rules' own ceiling for that muscle (`areaCeiling`).

**Addendum (2026-12-22): kits that cannot build upper days train full body.** When a kit allows fewer than two of the press and pull movements (bodyweight with no floor work leaves only a wall push-up), the week is full body (`upperKitThin`), as the coaches wrote these plans; Why names the same split. Holds do not count toward a session's three lifts, and single-set extras are dropped when a session keeps three lifts (never priority work).


## D-43 Age and body size shape the dose (2026-12-23)

Two independent coach reviews (trainer + physician brief, ACSM older-adult and obesity guidance) of 12 new profiles that differ by age, height and weight agreed on changes the template missed. The builder now applies them after the template (`personAdjust`, templates.ts), to template and library plans alike:

- from 60, or from 50 with a BMI of 30+: about 2 sets an exercise, 10–15 reps (strength main lifts 3 sets of 5–8), at least 2 reps in reserve;
- 55–59: no exercise above 3 sets, accessories at 2;
- BMI 30+: at least 2 reps in reserve on every set;
- avoiding heavy straining: no exercise above 3 sets;
- home-only band and (trained) bodyweight leg work: 12–20 reps, only in time the session has spare after priorities.

Agreement with the coach panels (same scoring as D-42): age/body profiles 82.6 → 88.1; the original 20 profiles 88.5 → 88.9. The two coaches agree with each other at about 94, which is the practical ceiling. Under-55s with a BMI under 30 get the same plan as before. The plan signature carries only the band (gentle, mild, bmi30), so other people's plans are not rebuilt by this; TEMPLATE_VERSION moved to v8 for the band-rep and straining rules.

## D-44 Priority muscle minimum dose (2026-12-23)

A chosen priority muscle that is still under 8 direct sets a week (experienced) or 6 (intermediate)
after the usual priority add-ons gets topped up: one more set on an exercise already there when it is
a set or two short, otherwise a new exercise on a day that doesn't train it yet, while time allows.
Only the exact muscle chosen counts (Arms chosen for biceps doesn't add triceps).
Source: both coach panels gave a biceps priority 7–8 direct sets at 4 days, and about 8 to experienced
lifters even without one; the app gave a 6-day, 45-minute biceps priority only 7 (3 without).
Effect: that case now gets 10 over three days; coach agreement unchanged (88.2 / 89.5 general, 88.1
age-body); library 115/115. Template version templates-v9.

## D-45 AI assistant connector (MCP) (2026-12-23)

A person can connect Claude, ChatGPT or another MCP client to their own account and talk about their
training; the assistant can read everything and ask for plan changes. The app stays in charge.
- Off by default, turned on per person in Settings → AI assistants. Turning it off disconnects every app.
- Sign-in is OAuth 2.1 with PKCE and dynamic registration, on our own page, with the person's 6-digit
  number (same guess limits as the app). Redirects only to claude.ai / claude.com / chatgpt.com /
  openai.com hosts or loopback. Tokens are hashed; access 1 h, refresh 60 days and rotated.
- The MCP endpoint (/mcp, Streamable HTTP, JSON only, stateless) acts as an ordinary user, never admin,
  and cannot call /v1. Reads reuse the app's routes. Rate limits: 300 calls and 40 changes an hour.
- Changes go through the app's checks: schedule, goals and priorities rebuild with the plan rules;
  a chosen exercise ("pin") is accepted only if approved, possible with the place's kit, clear of limits
  and pain, the same movement, and not already in that session. Pins survive rebuilds and block rotation
  while still allowed; today's swaps still win. Sets and reps always come from the rules.
- Every change is logged and can be undone from Settings or by the assistant.
- No Claude call is made by RepRhythm (A15 holds); the person's own AI account does the thinking.

## D-46 Extra exercises and catalog batch 13 (2026-12-23)

- An assistant can add up to 2 approved **accessory** exercises to the end of a session
  (`add_extra_exercise`, stored as `exercise_pins` rows with pattern `extra`). Main lifts are refused:
  they change the plan's balance, so they go through `choose_exercise` instead.
- Dose comes from the rules: 2 sets, 12–20 reps for wrist work (small muscles, light loads) or 10–15
  otherwise, 2 reps in reserve, 60 s rest. Extras go last and are dropped first when time is short.
- Refused when not approved, not possible with the place's kit or limits, already in the session, or
  when it would take a main muscle past the plan's weekly direct-set ceiling (`weeklyCeiling`).
  `preview: true` checks without saving (also on `choose_exercise`).
- New movement patterns `wrist_flexion` and `wrist_extension` (forearms). No template slot uses them,
  so wrist work enters a plan only when a person adds it.
- Batch 13 (release catalog-r353): Smith row, EZ-bar reverse curl, dumbbell and barbell wrist curls,
  dumbbell reverse wrist curl, single-leg press, incline dumbbell curl. Independent coach/physio review;
  the single-leg press keeps the leg press's bracing and breath-hold tags (pressure comes from effort,
  not total load).
- Not changed, with reasons: hip thrusts do not replace squat, hinge or lunge slots (they train glutes
  but little quad or hamstring; glute priority already adds a hip-extension slot). No "no squats" limit:
  reporting pain on a squat already pauses its similarity group and keeps the leg press. A lower-back
  limit needs a clinically reviewed mapping first. "Arms" already counts biceps and triceps.

## D-47 Working weights (2026-12-23)

- `set_working_weight` saves a person's current load and reps for an exercise (`working_weights`).
  It stands in as "last time" only while no sets are logged for that exercise; logged sets then decide.
- Stored in the app's convention: dumbbell work per dumbbell (a two-dumbbell total is halved), bar
  work as the total (plates per side × 2 + bar; 20 kg barbell, 10 kg EZ bar, Smith bar weight must be
  given). Undo restores the previous value.

## D-48 Round 2 from an assistant's plan review (2026-12-24)

- **Weeks:** one rule for every weekly count (`weekStartOf`): the person picks the first day of
  their week (`weekStartsOn`, Settings or `update_schedule`; Monday when unset). This week and the
  six-week history use the same calendar weeks, and days before the plan starts are not planned.
- **This week's muscles:** every muscle the plan trains is listed; every muscle of a priority area is
  marked (arms = biceps and triceps).
- **Side delts:** lateral raises no longer make way as the third weekly isolation slot, keep their
  sets under specialisation, and keep two sessions a week when time is trimmed. No compound lift
  trains the side delts fully (overhead pressing about half, incline and flat pressing barely), and
  10+ weekly sets grow muscle better than under 5 (Schoenfeld 2017; Pelland 2024, fractional
  counting). Six-day intermediate plan: 4 → 9 direct sets a week with a priority, all sessions within
  45 min. When a muscle is over its weekly ceiling and no exercise aimed at it can lose a set, helper
  accessories (rear-delt flies for the upper back) give one instead. Templates v10.
- **Core stability reps** (anti-extension, anti-rotation, side work): no reps-in-reserve target; slow,
  controlled reps instead (they are limited by control, not fatigue). One-side and alternating
  exercises say "per side" in the app, the PDF and the assistant.
- **Assistant tools:** previews for add_limit, update_goals and update_schedule (built in memory,
  never stored); find_exercises pages (total, truncated, nextCursor; secondary muscles optional);
  add_extra_exercise names where a main lift can go (a planned movement or the priority that adds
  it), leaves out exercises already in the session, and refuses to pass the session length unless
  allowLonger; list_working_weights and clear_working_weight (undoable).
- **Batch 14** (catalog-r354): incline barbell bench press, Smith incline press, single-arm cable
  pulldown, cable rear delt fly, rope hammer curl, calf press on the leg press, barbell shrug.
  Independent review; the incline presses carry the bench press's tags and pain group.
