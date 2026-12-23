# Operations runbook

RepRhythm runs as one Cloudflare Worker per environment. The Worker serves the API (`/v1`), the
installable web app (embedded at deploy time), a Durable Object that runs plan generation, and a
15-minute cron for reminders and housekeeping. Data lives in one D1 database per environment.

| Environment | Worker | D1 database | Purpose |
|---|---|---|---|
| staging | `reprhythm-staging` | `reprhythm-staging` | testing, catalog review, dev tooling |
| pilot | `reprhythm-pilot` | `reprhythm-pilot` (not created yet) | invited people |

## Secrets

Set with `npx wrangler secret put NAME --env <staging|pilot>` from `apps/worker`. Never commit them,
never paste them into chat, and never put them in the web app.

| Secret | Needed | What it is |
|---|---|---|
| `ACCOUNT_PEPPER` | yes | random 32+ bytes; hashes account numbers. Changing it locks everyone out. |
| `BOOTSTRAP_CODE` | first account only | one-time code that creates the owner account; delete it afterwards |
| `ANTHROPIC_API_KEY` | for personal plans | without it everyone keeps the starter plan |
| `VAPID_PRIVATE_JWK` | for reminders | web push signing key (JWK); the subject is the Worker URL, never an email |
| `DEV_TOOLS_KEY` | staging only | catalog tooling. **Never set it on pilot**; the dev routes also refuse to run there. |

Optional plain settings (`vars` or secrets): `CLAUDE_MODEL`, `GENERATION_CAP_PER_MONTH` (per account,
default 10), `GENERATION_CAP_GLOBAL` (all accounts per month, default 200), `DEV_CLAUDE_DAILY_CAP`
(staging tooling, default 30).

## Deploying

Preferred: GitHub → Actions → **Deploy** → choose the environment. The workflow runs every check
(typecheck, all tests, catalog validation, pose check, coverage gate), applies D1 migrations, and
deploys. It needs repository secrets `CLOUDFLARE_API_TOKEN` (Workers + D1 edit on the account) and
`CLOUDFLARE_ACCOUNT_ID`.

By hand, from the repository root:

```bash
pnpm install --frozen-lockfile && pnpm typecheck && pnpm test && pnpm catalog:coverage -- --gate
```

```bash
cd apps/worker && npx wrangler d1 migrations apply DB --remote --env staging
```

```bash
pnpm --filter @reprhythm/web build && (cd apps/worker && npx tsx scripts/embed-assets.ts && npx wrangler deploy --env staging)
```

Migrations are forward-only and additive. Apply them before deploying the code that uses them.

## Catalog releases

Approved exercises are reviewed in staging and frozen as a release file in `content/releases/`.

- Export the approved set from staging:
  `npx wrangler d1 execute DB --remote --env staging --json --command "SELECT id, version, data FROM catalog_exercises WHERE status='approved' ORDER BY id; SELECT value FROM catalog_meta WHERE key='revision'" > approved.json`
  (from `apps/worker`; keep only the JSON array part of the output)
  then `pnpm catalog:release export approved.json` (writes `content/releases/catalog-r<revision>.json`).
- Check one: `pnpm catalog:release check "$PWD/content/releases/catalog-r352.json"` (give an absolute path: the command runs inside `tools/catalog`) (CI checks all of them).
- Load into a database: `pnpm -s catalog:release sql "$PWD/content/releases/catalog-r352.json" > /tmp/seed.sql`
  then `npx wrangler d1 execute DB --remote --env pilot --file /tmp/seed.sql`. Loading is an upsert
  and never lowers a record's version.
- Roll back to an earlier release: generate with `--replace`. Records the release doesn't hold are
  retired, so plans built afterwards stop using them. Plans already built keep their snapshot.

## Rebuilding the decision pack (D-36)
Rebuild after a new catalog release, a guidance change or a prompt change. The calls go through the
staging Worker's admin-only `/v1/admin/decisions/ask` (404 everywhere else), which uses its saved
Claude key; sign-in uses the staging owner number from a private file.
```bash
BASE=https://reprhythm-staging.reprhythm.workers.dev OWN_FILE=/path/to/owner-number.txt pnpm --filter @reprhythm/catalog-tools decisions all
pnpm --filter @reprhythm/catalog-tools decisions generate
pnpm -r test
```
Add `--batch` to send the calls through the Message Batches API (half price; answers within hours)
and `--budget <dollars>` to cap spend. Without API credit, `decisions prep --dir <dir>` writes work
files that can be answered in a Claude Code session; `decisions check` validates an answer file and
`decisions ingest --input X.json --answers X.review.json --proposed X.author.json` saves it.
Answers are saved after each decision in `content/decisions/` (with the first proposal and the
reviewer's fixes), so a stopped run resumes. To redo everything, delete those files first.
After approving new exercises, `decisions refresh --ids a,b` drops only the lists whose candidates
include them (and the restriction lists built from a dropped no-limit list); `prep` then writes just those.
`generate` refuses a pack that fails `checkPack`. Commit the JSON and the generated file together.

## Backups and restore

D1 keeps 30 days of point-in-time history (Time Travel).

```bash
npx wrangler d1 time-travel info DB --env pilot
```

```bash
npx wrangler d1 time-travel restore DB --env pilot --timestamp <ISO time before the problem>
```

Restoring rewinds the whole database, including workouts logged since. Before a risky change, take an
export as well: `npx wrangler d1 export DB --remote --env pilot --output backup.sql`.

## First pilot deploy

Done on 2026-12-20: database `reprhythm-pilot` (APAC location, nearest to Pakistan); it now holds release
catalog-r354 (loaded 2026-12-24), and the Worker is at https://reprhythm-pilot.reprhythm.workers.dev. The steps, for a rebuild:


1. `cd apps/worker && npx wrangler d1 create reprhythm-pilot --location apac`, and put the printed id in place of
   `REPLACE_WITH_PILOT_D1_ID` in `apps/worker/wrangler.jsonc`. Commit it (the id is not a secret).
2. Apply migrations: `npx wrangler d1 migrations apply DB --remote --env pilot`.
3. Seed the catalog from the newest release (see above).
4. Set secrets: `ACCOUNT_PEPPER`, `BOOTSTRAP_CODE`, `ANTHROPIC_API_KEY`, `VAPID_PRIVATE_JWK`.
   Do not set `DEV_TOOLS_KEY`.
5. Deploy (workflow or by hand with `--env pilot`).
6. Open the pilot URL, create the owner account with the bootstrap code, then delete it:
   `npx wrangler secret delete BOOTSTRAP_CODE --env pilot`.
7. Invite people from Settings → Invites.

## Checking a deployed app

`BASE=https://… OWNER=<owner number> node e2e/run-remote.mjs` runs the browser and API acceptance tests
against staging or the pilot. Each test person is a new "E2E fix test" account that is deleted at the
end. The owner only invites them; add `FEEDBACK=1` once the owner is onboarded to include the inbox
test. Afterwards, sign the owner out of the test phones from Settings ("Sign out the other phones").
Personal plans need `ANTHROPIC_API_KEY`; without it everyone keeps the starter plan.

## Watching it

- Logs: `npx wrangler tail --env pilot` (logs never hold account numbers, tokens, notes or prompts). Per-request invocation logs are off, so request headers are never stored; only the Worker's own log lines are kept. A line `auth_global_lock` means new sign-ins are paused for the hour after too many wrong numbers.
- Claude spend: `SELECT status, COUNT(*), SUM(calls) FROM generation_requests WHERE created_at >= date('now','start of month') GROUP BY status`.
- Stuck generation: rows left `running` over 10 minutes become `uncertain` the next time that person's plan design runs (it checks before starting).
- If Claude is down or over budget, people keep the starter plan; nothing else depends on Claude.

## Incidents

- Bad deploy: `npx wrangler rollback --env pilot` returns to the previous Worker version.
  Migrations are additive, so older code keeps working with a newer schema.
- Bad catalog entry: retire it in D1 (`UPDATE catalog_exercises SET status='retired' WHERE id=...`)
  and bump `catalog_meta.revision`, or roll back to the previous release.
- Leaked key: rotate the secret with `wrangler secret put`; for `ACCOUNT_PEPPER` this signs everyone
  out and their account numbers stop working, so rotate it only if it actually leaked.

## Plan library (D-42)

From `apps/worker`:

```bash
npx tsx scripts/plan-library.ts prep <dir>      # one brief per scenario
npx tsx scripts/plan-library.ts check <dir>/<id>.answer.json
npx tsx scripts/plan-library.ts rules           # how the rule plans fare against the gate
npx tsx scripts/plan-library.ts build <dir>     # bundle passing answers into src/library.generated.ts
```

Rebuild after a new catalog release (the briefs use `content/releases/catalog-r352.json`; r353 and r354 only added batches 13 and 14), a guidance change or a gate change, then run the tests and deploy. Live use re-checks every library plan for the person's own kit and limits, so a stale entry is skipped rather than served.


## Production readiness (final audit, 2026-12-22)

The pilot (`reprhythm-pilot`) is the production app for invited people. Four independent audits ran
against staging before release: security, correctness, ease of use and accessibility, and a response
test. Their findings were fixed or are listed below.

Before each release:

1. `pnpm -s lint && pnpm -r --no-bail typecheck && pnpm -r --no-bail test`, then check each one passed.
2. `npx tsx scripts/plan-library.ts checkall <answers>` passes for every stored plan (when rules changed).
3. Deploy staging and run the browser checks. Only then deploy the pilot and run
   `d36-pain` (gym and home), and check that no `E2E fix test` accounts are left.
4. After a pilot deploy, open the app once and check Today loads. If it doesn't, run `npx wrangler rollback --env pilot`.

Settled by the audits:

- Sign-in guesses take their slot before the number is checked, so guesses sent at the same time
  cannot pass the limit (5 an hour per connection, 30 an hour overall). IPv6 is limited per /64.
- The Worker runs next to its database (Smart Placement) and is minified. Most screens make several
  database round trips, so this is the main speed lever.
- Test-only switches work only where `ENVIRONMENT` is `staging` or `test`.

Open, for the owner to decide (none blocks the pilot):

- **Plan:** use Workers Paid. `/me/plan/why` and export use 10–33 ms of CPU, which can fail on the free
  plan's 10 ms limit, and the free daily request quota is small enough to be used up by a flood.
- **Custom domain:** `*.workers.dev` cannot take WAF or rate-limit rules. A custom domain allows a rule on
  `/v1/auth/*` and then needs an HSTS header.
- **Global sign-in pause:** 30 wrong numbers in an hour pause new-phone sign-ins for everyone for the hour
  (D-09). Phones already signed in are not affected.
- **Retired numbers:** numbers of deleted accounts can in principle be issued again (1 in 900,000 per new
  account). Keep a table of retired number hashes if the pilot grows.
- **Catalog load:** a new Worker instance reads the whole catalog once (about 1.5 s on its first request).
