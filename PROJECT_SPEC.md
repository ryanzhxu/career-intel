# Project Spec — Career Intelligence Platform

## What it is

A career intelligence platform. It automatically searches authorized job
sources, evaluates eligibility first (hard gates before any similarity
scoring), and shows evidence, gaps, provenance, freshness, salary basis,
confidence, and uncertainty for every recommendation.

It is global — no region restriction — but coverage is disclosed honestly per
search run, never claimed to be internet-wide.

## Who it's for

A job seeker who wants systematic, evidence-backed opportunity discovery
instead of manually re-checking a handful of job boards, and who wants to
know *why* a role is or isn't a fit before spending time on it — including
whether they're even eligible (work authorization, licensing, language,
salary floor) before any softer "how good a match" question is asked.

## The three search modes

- **local** — search for opportunities in the user's current location only.
- **relocation** — search for opportunities in one or more destination
  locations the user is willing to move to, factoring in corridor-level
  immigration/tax context (see `CorridorRoute`).
- **dual** — run local and relocation side by side as two lanes, so the user
  can compare them directly. This is explicitly a two-lane comparison, not a
  merged ranked list — see "no blended score" below.

## Eligibility-first principle

Every `OpportunityAssessment` runs hard eligibility gates
(`GateEvaluation`, evaluated against `GateRule`) *before* any similarity or
fit scoring happens. A gate result is one of three values: `pass`, `fail`,
`unknown`. `unknown` is a first-class result, not a fallback — it means the
system does not have enough evidence to say pass or fail, and it must be
shown to the user as "needs review," never silently defaulted to pass or
fail. `overallGateStatus` on the assessment is `eligible`, `blocked`, or
`needs-review` — derived from the gate evaluations, never overridden by a
similarity score.

Only after gates run does the system compute `FactorScore` rows — one row
per dimension (e.g. skills match, seniority match, compensation fit), each
carrying its own `confidence` (`high`/`medium`/`low`) and `basis`
(`declared`/`parsed`/`inferred`/`absent`). There is deliberately **no single
blended match percentage** anywhere in the product. A user sees several
factor scores with their individual confidence and basis, not one number
that hides how it was computed.

## Coverage honesty principle

Every `SearchRun` produces a `CoverageLog` recording exactly which sources
were searched (`sourcesSearched`), how many queries were issued, how many
listings came back, and what the known blind spots were
(`blindSpots`) — plus a `disclaimerVersion` so the disclaimer text shown to
the user is itself versioned and auditable. The product never says "we
search the whole internet" or implies coverage it didn't actually run. It
says: these named sources, at this time, with this much retrieved, and here
is what we know we're missing.

## Evidence and provenance

No claim about a user (qualification, achievement, metric, work
authorization, fit) is ever asserted unless it traces to an `EvidenceItem`
or `EligibilityDeclaration` record the user explicitly confirmed
(`verifiedByUser`). Documents generated for the user (resumes, cover
letters — see `Document`/`DocumentClaim`) record, per claim, which
`EvidenceItem` it came from and what transformation was applied
(`verbatim`/`reordered`/`rephrased`) — never an unattributed claim.

## Compensation honesty

`CompensationRecord.basis` is one of `posted`, `recruiter`,
`market-estimate`, `not-disclosed`. When `not-disclosed`, the UI shows "Not
disclosed" literally — it never substitutes an estimate for a posted figure,
and it never blurs the distinction between what the employer posted and what
the system inferred.

## Immigration/tax content

Corridor-level content (`Corridor`, `CorridorRoute`) is informational,
sourced (`sourceUrl`, `sourcePublishedAt`), and dated (`effectiveFrom`/
`effectiveTo`, `lastReviewedAt`). It is not legal advice, and its staleness
is trackable via `status` (`covered`/`not-covered`/`stale`).

## No autonomous external action

The system never applies, messages, emails, or posts on a user's behalf
without an explicit, separate confirmation for that specific action, taken
at the time of that action. There is no autonomous mass-application feature,
now or behind a flag.

## Multi-tenant by construction

Every user-scoped record carries `tenantId`. Every query in the codebase is
scoped by the `tenantId` resolved from the authenticated session
(`requireTenant()` in `src/lib/tenant.ts`). No query may omit it.
