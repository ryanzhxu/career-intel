# Architecture — Career Intelligence Platform

Six layers. Each layer has a clear job and only talks to the layers next to
it in the list below (ingest feeds decision, decision feeds orchestration,
orchestration feeds app UI, app UI is exposed through surface). Core sits
underneath all of them.

## 1. Core

Shared types, schema, and cross-cutting utilities every other layer depends
on.

- `prisma/schema.prisma` — every DB model.
- `src/lib/types.ts` — every enum-like union + const array (single source of
  truth for allowed values).
- `src/lib/db.ts` — Prisma client singleton.
- `src/lib/tenant.ts` — `requireTenant()`, the only way a route resolves
  `{ tenantId, userId }`.
- `src/lib/auth.ts` — NextAuth configuration.

## 2. Ingest

Pulls raw listings from authorized external sources and normalizes them into
`RawListing` / `JobListing` / `ListingSourceLink` rows, recording
`SourceQuery` and `CoverageLog` provenance as it goes.

- `src/lib/connectors/types.ts` — `SourceConnector` interface, `FetchMeta`,
  `ConnectorQuery`, `RawListingInput`.
- `src/lib/connectors/{greenhouse,lever,usajobs,generic}.ts` — one connector
  per source, each independently swappable.
- `src/lib/connectors/registry.ts` — wires all connectors together; the
  parallelism boundary between connector implementations.

## 3. Decision

Turns a job listing plus a user's evidence/eligibility into an
`OpportunityAssessment`: hard gates first (`GateRule` → `GateEvaluation`,
results `pass`/`fail`/`unknown`), then per-dimension `FactorScore` rows
(never a single blended score). Also owns compensation basis
(`CompensationRecord`) and corridor/immigration content
(`Corridor`/`CorridorRoute`).

Lives in `src/lib/` modules that later tasks add under this layer's
responsibility (e.g. a gate-evaluation module, a scoring module) — none
exist yet in T-01; only the schema and contracts they'll produce/consume are
frozen.

## 4. Orchestration

Coordinates a `SavedSearch` into a `SearchRun`: issuing `SourceQuery`
requests across connectors, deduping into `JobListing`, running the decision
layer per listing to produce `OpportunityAssessment` rows, and writing the
`CoverageLog`. Also owns scheduled refresh (`api/cron/refresh`) and usage
accounting (`UsageCounter`, `EntitlementSet`/`QuotaCheck` from
`src/lib/types.ts`).

## 5. App UI

Next.js App Router pages and shadcn/ui components that render search
results, assessments, the tracker, documents, profile intake, billing, and
privacy controls. `src/components/ui/` holds the shadcn/ui primitives
(base-nova style); feature-level components live under `src/components/`
alongside them as later tasks add them.

## 6. Surface

The externally-callable boundary: API routes under `src/app/api/**/route.ts`,
each backed by a Zod contract in `src/lib/contracts/*.ts`. This is the only
layer external clients (including the App UI layer's own fetch calls) talk
to. Every route resolves `{ tenantId, userId }` via `requireTenant()` before
touching the database.

```
src/app/api/search/{run,saved}          -> src/lib/contracts/search.ts
src/app/api/listings[/[id]]              -> src/lib/contracts/listings.ts
src/app/api/assessment/[id]              -> src/lib/contracts/assessment.ts
src/app/api/tracker                      -> src/lib/contracts/tracker.ts
src/app/api/profile[/intake]             -> src/lib/contracts/profile.ts
src/app/api/corridor                     -> src/lib/contracts/corridor.ts
src/app/api/documents                    -> src/lib/contracts/documents.ts
src/app/api/billing/{checkout,portal}    -> src/lib/contracts/billing.ts
src/app/api/webhooks/stripe              -> raw body + Stripe signature (no Zod)
src/app/api/privacy/{export,delete,consent} -> src/lib/contracts/privacy.ts
src/app/api/cron/refresh                 -> CRON_SECRET header (no Zod)
```

## Data flow, end to end

```
Connectors (ingest)
  -> RawListing / JobListing (core, via Prisma)
  -> Decision layer: GateEvaluation, FactorScore, CompensationRecord
  -> OpportunityAssessment (core, via Prisma)
  -> Orchestration: SearchRun + CoverageLog record what happened
  -> Surface: API routes read/write via requireTenant()-scoped queries
  -> App UI: renders assessments, listings, tracker, documents
```
