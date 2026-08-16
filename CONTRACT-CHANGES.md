# Contract Changes

`prisma/schema.prisma`, `src/lib/types.ts`, `src/lib/contracts/*.ts`, and
`src/lib/connectors/registry.ts` are frozen. They were written once, in T-01,
so that 37 later tasks can build against a stable contract without stepping on
each other. Later tasks may **not** edit these files.

If a later task needs a change to one of these files:

1. Do not edit the file.
2. Append a row to the table below describing the change you need and why.
3. Stop. Do not work around the missing change by duplicating logic elsewhere
   in a way that will conflict with the eventual fix.

A human (or a dedicated follow-up task with explicit authority to edit frozen
files) reviews this table and applies changes centrally.

| Task | File | Change needed | Why |
| ---- | ---- | -------------- | --- |
| T-03 | src/lib/db.ts | Prisma 7 needs a runtime driver adapter | PrismaClient threw "A driver adapter is required to connect to your database" on every query. The CLI reads prisma.config.ts but the client does not. APPLIED centrally: added @prisma/adapter-better-sqlite3 + better-sqlite3 and wired PrismaBetterSqlite3 in db.ts. Note the export is `PrismaBetterSqlite3` (lowercase q-l-i-t-e), not `PrismaBetterSQLite3`. |
| T-07 | vitest.config.ts | Per-test-file database isolation | T-07's test called `db.tenant.deleteMany({})`, wiping global state. It passed alone and broke T-03 once merged. APPLIED centrally: vitest.globalSetup.ts builds one migrated template DB; vitest.setup.ts copies it per test file and points DATABASE_URL at the copy. EVERY TEST FILE NOW GETS A PRIVATE DB — you may deleteMany() freely, and you must not assume any seed data exists. |
| T-02 | src/app/api/audit/sign-out/route.ts | Identity must come from session | The route read userId/tenantId from the JSON body, letting any unauthenticated caller forge audit rows for any tenant. FIXED before merge: now uses requireTenant(). |
| T-15 | prisma/schema.prisma | CorridorRoute.sourcePublishedAt made nullable | Many official immigration pages carry no visible publication date. The column was non-nullable, so T-15 stored the Unix epoch as an "unknown" sentinel and translated it back to null on read. Any consumer querying CorridorRoute directly (T-24, T-38) would have seen 1970-01-01 and could have rendered it as a real publication date. APPLIED centrally: migration 20260814025515, sentinel removed, null now means "no date visible on the source page". |
| T-20 | src/middleware.ts | Middleware matcher does not protect (app) route group | The middleware.ts matcher is `['/app/:path*']`, which matches URLs starting with /app. However, the (app) route group in Next.js does not add /app to the URL path — pages under src/app/(app)/ are served at their actual paths (e.g., /searches, /opportunities, not /app/searches). This means the middleware never matches (app) routes, leaving them without the intended middleware protection. T-20 mitigates this by calling requireTenant() defensively in src/app/(app)/layout.tsx, which redirects unauthenticated users to /signin. However, this is defense-in-depth and should not replace middleware protection. The matcher should be updated to properly protect the (app) routes. Recommend: change matcher to `['/:path*']` or explicitly list routes like `['/searches/:path*', '/opportunities/:path*', ...]` to cover all authenticated pages. |
| T-40 | src/lib/contracts/corridor.ts | CorridorResponseSchema.sourcePublishedAt made nullable | The route handler as first written coerced a null sourcePublishedAt to '' to satisfy the frozen z.string() type, and its own test literally labeled this "honest." It is the opposite: CorridorRoute.sourcePublishedAt was made nullable in T-15 v2 specifically to represent "no publish date visible on the source page" without fabricating a placeholder (see the epoch-sentinel fix in DECISIONS.md). An empty string re-introduces the same class of dishonesty in a different disguise. APPLIED: schema changed to z.string().nullable(), route passes the real value through, test rewritten to assert null is preserved. |
| Prod-launch | prisma/schema.prisma | Added ProcessedStripeEvent model | Stripe can redeliver the same webhook event.id (timeout, non-2xx response); the only existing guard was a narrow per-handler check on stripeSubscriptionId that didn't cover the other 3 event types. APPLIED: new model `ProcessedStripeEvent { id String @id; processedAt DateTime @default(now()) }` (migration 20260816032029), handleWebhookEvent now creates a row keyed on event.id before dispatching and returns early (not an error) on a P2002 unique-constraint hit. |
| Prod-launch | src/lib/types.ts, src/lib/contracts/listings.ts | Added seeTopMatchesUnblurred entitlement + masked field on listing responses | New free-tier upgrade teaser: exceptional matches (overallGateStatus 'eligible' + several high-confidence FactorScore rows) are masked for tenants without this entitlement. APPLIED: `EntitlementSet.seeTopMatchesUnblurred: boolean` (derived as `planKey !== 'free'`, no seed-data change needed); `listingSummarySchema` (used by both /api/listings and /api/listings/[id]) gets a `masked: boolean` field. Masking happens server-side in the route handlers — title/companyName (and descriptionText/applyUrl on the detail response) are replaced with a placeholder before the response leaves the server, never hidden by CSS alone. |
