-- Starting weights an assistant saved for the person (D-47): used as "last time" for an exercise
-- until real sets are logged for it. Load follows the app's convention (per dumbbell; barbell total).
CREATE TABLE IF NOT EXISTS working_weights (
  account_id TEXT NOT NULL,
  exercise_id TEXT NOT NULL,
  load_kg REAL NOT NULL,
  reps INTEGER NOT NULL,
  set_on TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (account_id, exercise_id)
);
