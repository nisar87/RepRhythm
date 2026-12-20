# RepRhythm

An invite-only, installable workout app. It plans training weeks from an approved exercise catalog,
guides each workout with illustrated exercises, and adapts to logged sets, pain reports and
restrictions. Routine use (today's workout, swaps, logging, progression) never calls an AI model; an
optional personal plan is drafted by Claude and checked against the same rules as the starter plans.

## Layout

| Path | What |
|---|---|
| `apps/web` | React + Vite PWA (offline shell, outbox for sets) |
| `apps/worker` | Cloudflare Worker: `/v1` API, D1, plan-generation Durable Object, cron |
| `packages/contracts` | shared zod schemas |
| `packages/planning` | templates, scheduler, volume, progression, swaps, validation of Claude plans |
| `packages/mannequin` | exercise illustrations (poses rendered to SVG) |
| `content/catalog` | starter exercises and review batches; `content/releases` frozen approved sets |
| `tools/catalog` | catalog validation, coverage gate, releases |
| `db/migrations` | D1 schema |
| `docs` | decisions (`decisions.md`), audits, operations runbook |

## Develop

Node 22 and pnpm 10.

```bash
pnpm install
```

```bash
pnpm db:migrate:local && pnpm dev
```

```bash
pnpm typecheck && pnpm test && pnpm catalog:validate && pnpm catalog:coverage -- --gate
```

## Deploy and operate

See [docs/operations.md](docs/operations.md): environments, secrets, deploy workflow, catalog
releases, backups, the first pilot deploy and incident steps. Product and engineering decisions are
recorded in [docs/decisions.md](docs/decisions.md).

## Privacy

Account numbers are stored hashed. Claude receives only restriction codes and compact training
evidence, never names, dates, notes, measurements or tokens. Keys live only in Worker secrets.
