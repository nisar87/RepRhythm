# Nutrition and recovery method (`nutrition-v1`)

Covers NUT-01 (daily targets) and NUT-02 (sleep and fluids). The code is in `packages/planning/src/nutrition.ts`. The tests in `packages/planning/test/nutrition.test.ts` pin hand-worked examples. Nothing here calls Claude, and every number is deterministic.

## Inputs

| Input | Required for targets | Used for |
|---|---|---|
| Age | yes (from setup) | Resting energy, sleep range |
| Height, weight | yes (optional to give) | Resting energy, protein, fat floor |
| Body for the energy equation (male/female) | yes (optional to give) | Resting energy constant (+5 or −161 kcal) |
| Daily activity outside training | yes (optional to give) | Activity factor |
| Training days and minutes | from setup | Training energy |
| Primary goal, experience | from setup | Goal adjustment |

If any optional input is missing, targets are **unavailable** and the card asks for the missing details. Training works the same without them. These inputs are not part of the program signature, so changing them never replans or calls Claude.

## Daily energy

1. **Resting energy:** Mifflin-St Jeor (1990), `10·kg + 6.25·cm − 5·age + 5` (male) or `− 161` (female). In a systematic review of predictive equations it was the one most often within 10% of measured values in non-obese and obese adults (Frankenfield et al., *J Am Diet Assoc* 2005).
2. **Activity outside training:** resting energy is multiplied by 1.25 (mostly sitting), 1.40 (on feet some), 1.55 (on feet most) or 1.70 (physical job). Training is excluded here so it is not counted twice.
3. **Training energy:** `(4.0 METs − 1) × kg × weekly training hours ÷ 7`. The 2024 Adult Compendium of Physical Activities lists resistance training at about 3.5–5 METs. 4.0 allows for rest between sets.
4. **Goal adjustment:**
   - Fat loss: −20% of maintenance, at most 500 kcal, and never below resting energy. This aims at roughly 0.5–1% of body weight a week, which favours keeping muscle (Helms et al., *JISSN* 2014).
   - Muscle gain: +10% for beginners and returning lifters, +5% for intermediate and experienced, at most 300 kcal. Trained lifters gain muscle more slowly, so a smaller surplus limits fat gain (Iraki et al., *Sports* 2019).
   - Strength and maintenance: no change.
5. **Rounding:** calories to the nearest 50 kcal.

## Macronutrients

- **Protein:** 1.6 g/kg/day, the point beyond which extra protein added little to resistance-training gains in Morton et al. (*Br J Sports Med* 2018). Fat loss uses 2.0 g/kg to help keep muscle in a deficit (ISSN position stand, Jäger et al. 2017: 1.4–2.0 g/kg, higher when dieting). Above BMI 30 the weight at BMI 27 is used, so the target stays realistic.
- **Fat:** the larger of 25% of calories and 0.6 g/kg. This sits within the 20–35% range in the ACSM / Academy / Dietitians of Canada joint position (Thomas et al. 2016).
- **Carbohydrate:** the remaining calories.
- **Rounding:** grams to the nearest 5 g. The macro calories add back to the target within 25 kcal.

## Recovery guidance (NUT-02)

- **Sleep:** 7–9 h for ages 18–64 and 7–8 h for 65+ (National Sleep Foundation, Hirshkowitz et al. 2015). AASM/SRS consensus (Watson et al. 2015) recommends at least 7 h for adults.
- **Fluids:** EFSA (2010) adequate total water intake is 2.5 L/day for men and 2.0 L/day for women. About 20% comes from food, so the guide shows about 2.0 L (men) or 1.6 L (women) of drinks, and 1.6–2.0 L when the equation input is not given.
- **Training and heat:** add roughly 0.5 L per hour of training. Drink more in hot weather; pale yellow urine is a simple check. Sweat rates vary widely (ACSM fluid replacement position stand, Sawka et al. 2007), and heat matters in Pakistan's summers.
- **Clinician limits:** if a high blood pressure, blood sugar or other medical restriction is active, the card first says that a doctor's limits on fluid, salt, sugar or calories take priority.
- **No logging:** there are no sleep or water logs and no recovery notifications.

## Snapshots and privacy

- **Snapshots:** each distinct set of inputs and results is stored once in `nutrition_snapshots` (method, inputs, targets, time), so a past number can be explained. Snapshots are included in the data export and removed when the account is deleted.
- **Privacy:** height, weight and body inputs never go to Claude, logs or notifications.

## Out of scope in v1

- Workout calorie-burn estimates (PRG-02, P2).
- Supplements (NUT-03, disabled until content review).
- Meal plans.
- Opt-in weight-trend review. Until that exists, the "How this is worked out" sheet suggests adjusting by 100–200 kcal if the 2–3 week trend doesn't match the goal.
