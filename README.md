# Career Intelligence Platform

A career intelligence platform. It automatically searches authorized job
sources, evaluates eligibility first (hard gates before any similarity
scoring), and shows evidence, gaps, provenance, freshness, salary basis,
confidence, and uncertainty for every recommendation. It supports three
search modes: local, relocation, and a dual-lane local-vs-relocation
comparison. It is global — no region restriction — but coverage is disclosed
honestly per search run, never claimed to be internet-wide.

See `PROJECT_SPEC.md` for the full product description and `ARCHITECTURE.md`
for how the codebase is laid out.

## Status

This repo is at task **T-01 of 38**: scaffold and frozen contracts only. No
business logic exists yet. Every API route returns `501 not implemented`.
Every source connector throws `not implemented`. See `TODO.md` for the task
list and `AGENTS.md` for how later tasks should work in this repo.

## Setup

```bash
npm install        # already done as part of T-01; do not re-run for a fresh
                    # dependency set — see AGENTS.md "no further npm install"
cp .env.example .env
# fill in .env with real values as each integration is built (T-02+)
```

`.env` already has a working `DATABASE_URL="file:./dev.db"` for local SQLite
development — no further setup is needed to run migrations locally.

## Run

```bash
npm run dev         # start the Next.js dev server
```

## Database

```bash
npm run db:migrate  # npx prisma migrate dev
npm run db:studio   # npx prisma studio
npm run db:seed     # npx tsx prisma/seed.ts (seed script added by a later task)
```

The only migration committed so far is `prisma/migrations/*_init`, generated
in T-01. This is the ONLY migration until T-35 — do not run
`prisma migrate dev` with schema changes before then; see `AGENTS.md`.

## Test

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm run test         # vitest run
```

Playwright is installed for later end-to-end test tasks; no `playwright.config.ts`
or e2e tests exist yet.

## The 10 hard rules

These apply to every task, forever. They are not suggestions.

1. Never invent a fact about a user. Qualifications, achievements, metrics,
   work authorization, and fit come only from `EvidenceItem` or
   `EligibilityDeclaration` records the user confirmed.
2. Never invent compensation. If basis is `not-disclosed`, display "Not
   disclosed". Never substitute an estimate for a posted figure.
3. `unknown` is a real result. Never convert unknown to pass or fail. Surface
   it as "needs review".
4. Never claim broad or internet-wide coverage. State only the named sources
   that ran, with their timestamps.
5. Never take an external action (apply, message, email, post) without an
   explicit, separate user confirmation for that specific action.
6. Every query is scoped by `tenantId`. No query may omit it.
7. Immigration and tax content is informational, sourced, and dated.
8. No autonomous mass application. Not now, not behind a flag.
9. No single blended match percentage anywhere. Ever.
10. Never hardcode secrets. Use environment variables and ship a
    `.env.example`.

## Stack

Next.js 16 (App Router, TypeScript, Tailwind, ESLint), Prisma 7 + SQLite
(dev)/Postgres (prod), NextAuth v4, Zod, Stripe, shadcn/ui (`base-nova`
style, `@base-ui/react` primitives), Vitest, Playwright.
