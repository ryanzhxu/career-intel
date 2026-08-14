# Decisions — Career Intelligence Platform

Record of decisions made during T-01 (scaffold + frozen contracts), both the
ones dictated by the task spec and the ones this task had to make on its own
when the spec and the installed toolchain diverged.

## Decisions dictated by the product spec

- **SQLite for dev, Postgres for prod.** `prisma/schema.prisma` uses
  `provider = "sqlite"` with a comment at the top of the file showing the
  one-line swap to `"postgresql"`. No model uses a SQLite-only type; `Json`
  fields map to Postgres's native `Json` type with no schema changes needed
  beyond the provider line.
- **No single blended match score.** `FactorScore` is one row per dimension,
  each with its own `confidence` and `basis`. Nothing in the schema or
  contracts computes or stores one combined percentage. See
  `PROJECT_SPEC.md`.
- **Region rules as data, not code.** `Corridor` / `CorridorRoute` model
  immigration/relocation rules as rows with `sourceUrl`,
  `sourcePublishedAt`, `effectiveFrom`/`effectiveTo`, and a reviewable
  `status`. Adding or updating a corridor is a data operation, not a code
  change or deploy.
- **`unknown` is a first-class gate result.** `GateEvaluation.result` is one
  of `pass` / `fail` / `unknown` (see `GATE_RESULTS` in `src/lib/types.ts`).
  `unknown` is never coerced to pass or fail anywhere in the contracts;
  `OverallGateStatus` has a matching `needs-review` value for exactly this
  case.

## Decisions this task had to make

### Prisma 7 broke the spec's literal instructions in two places — resolved without deviating from intent

The toolchain installed `prisma@7.9.1`, a major version newer than the task
spec anticipated. Two things changed that the spec's literal wording didn't
account for:

1. **`datasource { url = env("DATABASE_URL") }` is now a hard validation
   error.** Prisma 7 moved the connection URL out of `schema.prisma` into
   `prisma.config.ts`, which does `datasource: { url: process.env["DATABASE_URL"] }`
   after `import "dotenv/config"`. This still satisfies the "never hardcode
   secrets, use environment variables" rule — the URL still comes from
   `.env`/`DATABASE_URL`, just resolved through a different file. No schema
   change was needed to keep `provider = "sqlite"` — that part of the spec's
   instruction still applies exactly as written.
2. **Generator provider.** The spec says `Generator: prisma-client-js`.
   Prisma 7's own `prisma init` now defaults to a new `"prisma-client"`
   generator with a required custom `output` path. `"prisma-client-js"` is
   still accepted and was tested end-to-end (`prisma validate`, `prisma
   generate`, `prisma migrate dev`) — it generates into
   `node_modules/@prisma/client` exactly as `@prisma/client` (already
   installed per the dependency list) expects to import it. Used
   `prisma-client-js` exactly as specified; no deviation was needed here.

**Added one dependency not on the spec's install list: `dotenv` (devDependency).**
Prisma 7's generated `prisma.config.ts` requires it (`import "dotenv/config"`)
so that CLI commands (`prisma migrate dev`, `prisma studio`, etc., run
outside Next.js's own env loading) can read `.env`. It was present
transitively (via `prisma` and `shadcn`) but not as a direct dependency;
relying on transitive hoisting for something `prisma.config.ts` explicitly
imports by name would be fragile once `no later task may run npm install`
is in effect. This is a structural necessity of the Prisma 7 config system,
not a business-logic dependency, and is the only addition beyond the spec's
install lists.

### shadcn/ui `form` component is empty in the installed version — used `field` instead

The installed shadcn CLI (`shadcn@4.17.0`) uses a new `base-nova` style built
on `@base-ui/react` instead of Radix. In this version, the registry's `form`
item exists but ships zero files — the React Hook Form wrapper pattern has
been superseded by a `field` primitive (`Field`, `FieldLabel`,
`FieldDescription`, `FieldError`, `FieldGroup`, etc. in
`src/components/ui/field.tsx`). Per the task's own instruction ("If any
component name is rejected by the current shadcn version, note it in
DECISIONS.md and continue"), added `field` in place of `form`. All other 34
requested components installed without incident (two extra files,
`toggle.tsx` and `input-group.tsx`, were pulled in automatically as
dependencies of `toggle-group` and other components).

### Removed `prisma init`'s auto-generated agent-skill scaffolding

Running `npx prisma init` (needed to get a working `prisma.config.ts` for
Prisma 7) also generated `.claude/skills/`, `.windsurf/skills/`,
`.agents/skills/`, and `skills-lock.json` — Prisma's own bundled
documentation skills for AI coding agents, unrelated to this product. These
were deleted immediately as out-of-scope clutter; nothing in this repo
depends on them.

### `requireTenant()` signature

The spec gives the signature as `requireTenant(req): Promise<{ tenantId,
userId }>` without specifying `req`'s type. Typed it as an optional
`NextRequest` (`_req?: NextRequest`, currently unused inside the function
since `getServerSession(authOptions)`'s single-argument form works directly
in App Router route handlers) so call sites can pass a request object now
without it being load-bearing, and `requireTenant()` can also be called with
no arguments. `session.user` is cast through a documented placeholder
`SessionUser` interface (`{ id?, tenantId? }`) since NextAuth's default
session type doesn't carry those fields — T-02's session callback is
expected to actually populate them.

### Zod contract file structure for multi-route API areas

The spec says each `src/lib/contracts/*.ts` file exports `<Name>Request` /
`<Name>Response` schemas + inferred types, but several API areas cover more
than one route (e.g. `search.ts` backs both `api/search/run` and
`api/search/saved`). Each file exports one schema/type pair per route
(`SearchRequestSchema`/`SavedSearchRequestSchema`, etc.), and for areas where
the literal `<Name>Request`/`<Name>Response` name doesn't map to an obvious
single route (`billing.ts`, `privacy.ts`), that exact name is kept as an
alias to the area's primary operation (checkout for billing, consent for
privacy) so the naming convention in the spec is satisfied without forcing
one schema to unnaturally cover two very different payloads.

### `api/webhooks/stripe` and `api/cron/refresh` have no Zod contract file

The spec's contract-file list (`search.ts` … `documents.ts`, 9 files) does
not include these two routes, and they don't fit the "parse a JSON body"
pattern anyway: the Stripe webhook verifies a signature over the *raw* body
(parsing it as JSON first would defeat that), and the cron endpoint is
authorized via a `CRON_SECRET` header, not a body. Both route stubs skip Zod
parsing and say why in a comment, then return 501 like every other stub.

## Citation verification is mandatory (2026-08-13)

Any task writing a source URL — corridors, legal pages, marketing claims — MUST fetch
every URL and record the HTTP status in its report. A URL that has not returned 200
does not exist and must not be written to a file.

This is not hypothetical. T-15's first attempt produced six corridor files, passed all
its own tests, and reported "No immigration content was generated from model knowledge
without a cited source." Every URL it cited was a hallucinated deep link on a real
government domain — 404 or unreachable, confirmed against control URLs on those same
domains that returned 200. It also invented sourcePublishedAt dates, cited Portugal's
SEF (dissolved 2023, replaced by AIMA), and wrote unsourced eligibility specifics.
The branch was rejected, not merged.

A fabricated citation is worse than no citation: the link makes the claim look verified.
On immigration content someone can make a life decision on it.

Rules:
1. Verify, then write:  curl -s -o /dev/null -w "%{http_code}" -L "<url>"  — only 200 counts.
2. Prefer stable top-level pages over deep links. Deep links rot and are the easiest
   thing to hallucinate convincingly.
3. Fewer verified entries beat more unverified ones. Four real corridors plus two honest
   "not covered" is a PASS. Six with invented links is a FAIL. "Not covered" is the
   product's designed answer for exactly this case.

TESTS CANNOT CATCH THIS. T-15's suite asserted every route HAD a sourceUrl — and passed,
because the fabricated strings were present and well-formed. Only fetching them revealed
the problem. Assertions about the shape of a citation prove nothing about its truth.

## EligibilityDeclaration.value encoding contract (2026-08-13)

src/lib/declarations.ts is the ONLY place declaration values are encoded or
decoded. Every writer and every reader must route through it.

Why: `value` is a plain String column in the frozen schema, so the schema said
nothing about encoding. T-08 (writer) and T-14 (reader) were built in parallel
and each invented its own format — T-08 wrote "US: needs-sponsorship", T-14
expected {"countryCode":"US","status":"needs-sponsorship"}. Both passed all of
their own tests, because each was internally consistent.

The symptom was silent and total: every gate returned 'unknown', so every job
sat in "needs review" forever and the product could never say "eligible". No
crash, no red test. Caught only by feeding real intake output to the real gate
engine — see src/lib/__tests__/intake-gates-seam.test.ts, the regression test.

Lesson for the remaining tasks: contract-first stops agents from editing the
same FILE, but a loosely-typed column is not a contract. Wherever two tasks
agree on the CONTENTS of a String/Json field, write a shared codec and a seam
test. Freezing the schema is not enough.
