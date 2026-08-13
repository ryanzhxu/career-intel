<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md — Career Intelligence Platform

How future coding agents work in this repo. Read this before touching
anything. `PROJECT_SPEC.md` explains the product; `ARCHITECTURE.md` explains
the layers; `DECISIONS.md` explains why things are built the way they are;
`TODO.md` lists the 38-task build plan; `CONTRACT-CHANGES.md` is the process
for requesting a change to a frozen file.

## Project purpose

A career intelligence platform: authorized-source job search, eligibility
gates before scoring, evidence/provenance/confidence surfaced on every
recommendation, no invented facts, no blended match scores, no autonomous
external actions. Read `PROJECT_SPEC.md` for the full picture and the 10 hard
rules restated in `README.md`.

## Repo structure

```
prisma/schema.prisma        Every DB model. FROZEN.
src/lib/types.ts             Every enum-like union + const array. FROZEN.
src/lib/contracts/*.ts       Zod request/response schemas per API area. FROZEN.
src/lib/connectors/
  types.ts                   SourceConnector interface. FROZEN.
  registry.ts                Wires all connectors together. FROZEN.
  greenhouse.ts               One connector per file. Editable by the task
  lever.ts                    assigned to that specific connector, and only
  usajobs.ts                  that file — never registry.ts.
  generic.ts
src/lib/db.ts                 Prisma client singleton. FROZEN.
src/lib/tenant.ts             requireTenant() — the only way a route resolves
                               {tenantId, userId}. FROZEN.
src/lib/auth.ts                NextAuthOptions placeholder. T-02 replaces the
                               body (providers, adapter, callbacks). Not frozen
                               for T-02; frozen for everyone else once T-02 lands.
src/app/api/**/route.ts       One stub per API route, each returns 501 today.
                               Business logic goes here, task by task.
src/components/ui/            shadcn/ui components (base-nova style). The full
                               set requested for T-01 is installed; do not add
                               more without recording it in DECISIONS.md.
CONTRACT-CHANGES.md            Process + table for requesting frozen-file changes.
```

## Setup / test commands

```bash
npm install            # already run in T-01 — see "no further npm install" below
npm run dev             # Next.js dev server
npm run build            # production build
npm run lint              # eslint
npm run typecheck          # tsc --noEmit
npm run test                # vitest run
npm run db:migrate           # npx prisma migrate dev
npm run db:studio             # npx prisma studio
npm run db:seed                # npx tsx prisma/seed.ts
```

## Safety boundaries

These come directly from the product's hard rules (full list in `README.md`)
and apply to code you write, not just user-facing copy:

- Never write code that fabricates a user qualification, achievement, or
  eligibility fact. Everything must trace to an `EvidenceItem` or
  `EligibilityDeclaration` row.
- Never write code that estimates compensation when `basis` is
  `not-disclosed`. Display "Not disclosed" literally.
- Never collapse `unknown` gate results into pass or fail. `unknown` renders
  as "needs review" and nothing else.
- Never write copy or logic that implies coverage beyond the specific
  sources a search run actually queried.
- Never wire an "apply" / "message" / "email" / "post" action to fire without
  a separate, explicit confirmation step for that exact action.
- Never write a Prisma query that omits `tenantId` on a tenant-scoped model.
  Get `{ tenantId, userId }` from `requireTenant()` in every route handler and
  pass `tenantId` into every `where` clause.
- Never implement or scaffold automatic bulk/mass job application, under any
  flag, default-off or not.
- Never compute or display a single blended match percentage. Multiple
  `FactorScore` rows per assessment, never one combined score.
- Never hardcode a secret, API key, or credential. Add new env vars to
  `.env.example` with a comment, never with a real value.

## What files are frozen (do not edit without going through CONTRACT-CHANGES.md)

- `prisma/schema.prisma`
- `src/lib/types.ts`
- `src/lib/contracts/*.ts` (all files in that directory)
- `src/lib/connectors/types.ts`
- `src/lib/connectors/registry.ts`
- `src/lib/db.ts`
- `src/lib/tenant.ts`

If a task needs one of these changed, it must not edit the file. It appends a
row to the table in `CONTRACT-CHANGES.md` describing the change and why, then
stops that part of the work. This is what keeps 37 parallel-ish tasks from
overwriting each other's assumptions.

`src/lib/auth.ts` is the one exception: T-02 owns and replaces its body. Once
T-02 lands, treat it as frozen too unless a later task has an explicit,
narrow reason to touch NextAuth config (e.g. adding a provider), in which case
prefer additive changes over rewrites.

## No further `npm install`

All dependencies (business + dev + shadcn/ui components) needed to build this
product were installed in T-01, per that task's explicit instruction that "no
later task may run npm install." If you believe you need a new dependency,
say so explicitly to the user/reviewer instead of silently adding it — do not
add packages unilaterally. If a shadcn/ui component was rejected during T-01
(see `DECISIONS.md`), the same rule applies: don't silently `npx shadcn add`
something new.

## Prisma / migrations

The schema is frozen. There is exactly one migration
(`prisma/migrations/*_init`) until T-35, per T-01's instructions. Prisma 7
resolves `DATABASE_URL` through `prisma.config.ts` (not `datasource { url =
env(...) }` — that syntax is a validation error in Prisma 7). Don't try to
add a `url` line back into `schema.prisma`.

## How to continue implementation safely

1. Read `TODO.md` to find your task number and what it covers.
2. Read the relevant frozen contract files (`types.ts`, the specific
   `contracts/*.ts` file, `schema.prisma` models you'll touch) before writing
   code — they define the shape you must produce.
3. Implement inside the file(s) your task owns. Don't touch files owned by
   other tasks (see the connector registry rule above as the clearest
   example: four tasks each own one connector file, none of them touch
   `registry.ts`).
4. Every DB query you write must be scoped by `tenantId` from
   `requireTenant()`.
5. Run `npm run typecheck` and `npm run lint` before considering a task done.
6. If you hit a case where the frozen contracts don't fit what you need,
   don't work around it by inventing a parallel shape — log it in
   `CONTRACT-CHANGES.md` and stop that part of the work.
