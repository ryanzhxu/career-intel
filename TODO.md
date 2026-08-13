# TODO — Career Intelligence Platform build plan

38 tasks total. T-01 is done (this scaffold). T-02 through T-38 are
unstarted. This file is a tracking list, not a detailed spec for each task —
task-level detail lives wherever each task's own brief is issued from.

- [x] T-01 — Scaffold + frozen contracts (this task). Repo, dependencies,
      shadcn/ui, `prisma/schema.prisma`, `src/lib/types.ts`,
      `src/lib/contracts/*.ts`, `src/lib/db.ts`, `src/lib/tenant.ts`,
      connector contracts + stubs + registry, API route stubs (all 501),
      docs, initial migration.
- [ ] T-02 — NextAuth configuration (providers, Prisma adapter, session
      callback populating `tenantId`/`userId`). Replaces the body of
      `src/lib/auth.ts`.
- [ ] T-03 — unstarted
- [ ] T-04 — unstarted
- [ ] T-05 — unstarted
- [ ] T-06 — unstarted
- [ ] T-07 — unstarted
- [ ] T-08 — unstarted
- [ ] T-09 — unstarted
- [ ] T-10 — unstarted
- [ ] T-11 — unstarted
- [ ] T-12 — unstarted
- [ ] T-13 — unstarted
- [ ] T-14 — unstarted
- [ ] T-15 — unstarted
- [ ] T-16 — unstarted
- [ ] T-17 — unstarted
- [ ] T-18 — unstarted
- [ ] T-19 — unstarted
- [ ] T-20 — unstarted
- [ ] T-21 — unstarted
- [ ] T-22 — unstarted
- [ ] T-23 — unstarted
- [ ] T-24 — unstarted
- [ ] T-25 — unstarted
- [ ] T-26 — unstarted
- [ ] T-27 — unstarted
- [ ] T-28 — unstarted
- [ ] T-29 — unstarted
- [ ] T-30 — unstarted
- [ ] T-31 — unstarted
- [ ] T-32 — unstarted
- [ ] T-33 — unstarted
- [ ] T-34 — unstarted
- [ ] T-35 — unstarted (per README/AGENTS.md, this is expected to be the
      first task allowed to add a second Prisma migration)
- [ ] T-36 — unstarted
- [ ] T-37 — unstarted
- [ ] T-38 — unstarted

Likely candidates for T-03..T-38 based on the schema and contracts already
frozen (not authoritative — each task's actual brief governs): the four
source connectors (greenhouse, lever, usajobs, generic — one task each),
search orchestration, gate evaluation engine, factor scoring, compensation
parsing, corridor data population, tracker UI, document generation, profile
intake UI, billing/Stripe integration, privacy export/delete flows, cron
refresh scheduling, and end-to-end tests.
