// Career Intelligence Platform — shared types
// FROZEN FILE — see CONTRACT-CHANGES.md. Later tasks may not edit this file.
//
// This file is the single source of truth for every enum-like value used
// across the codebase. Prisma models store these as plain `String` columns
// (SQLite has no native enum type) — the const arrays below are what actually
// gets validated at runtime, and the TS union types are derived from them.
// src/lib/contracts/*.ts build z.enum() schemas from these same arrays so
// there is exactly one place each set of allowed values is defined.

// =============================================================
// USER INPUTS
// =============================================================

export const EVIDENCE_KINDS = [
  'employment',
  'education',
  'credential',
  'achievement',
  'skill',
] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const DECLARATION_TYPES = [
  'workAuth',
  'license',
  'language',
  'salaryFloor',
  'employmentType',
  'seniority',
  'locationLimit',
] as const;
export type DeclarationType = (typeof DECLARATION_TYPES)[number];

// =============================================================
// SOURCES AND LISTINGS
// =============================================================

export const AUTH_BASES = ['public-api', 'api-key', 'partner-agreement'] as const;
export type AuthBasis = (typeof AUTH_BASES)[number];

// =============================================================
// DECISION LAYER
// =============================================================

export const COMPENSATION_PERIODS = ['hour', 'day', 'month', 'year'] as const;
export type CompensationPeriod = (typeof COMPENSATION_PERIODS)[number];

export const COMPENSATION_BASES = [
  'posted',
  'recruiter',
  'market-estimate',
  'not-disclosed',
] as const;
export type CompensationBasis = (typeof COMPENSATION_BASES)[number];

export const GATE_RESULTS = ['pass', 'fail', 'unknown'] as const;
export type GateResult = (typeof GATE_RESULTS)[number];

export const OVERALL_GATE_STATUSES = ['eligible', 'blocked', 'needs-review'] as const;
export type OverallGateStatus = (typeof OVERALL_GATE_STATUSES)[number];

export const CONFIDENCES = ['high', 'medium', 'low'] as const;
export type Confidence = (typeof CONFIDENCES)[number];

export const SCORE_BASES = ['declared', 'parsed', 'inferred', 'absent'] as const;
export type ScoreBasis = (typeof SCORE_BASES)[number];

export const CORRIDOR_STATUSES = ['covered', 'not-covered', 'stale'] as const;
export type CorridorStatus = (typeof CORRIDOR_STATUSES)[number];

// =============================================================
// RUNS AND COVERAGE
// =============================================================

export const SEARCH_MODES = ['local', 'relocation', 'dual'] as const;
export type SearchMode = (typeof SEARCH_MODES)[number];

export const REFRESH_CADENCES = ['weekly', 'daily', 'twice-daily'] as const;
export type RefreshCadence = (typeof REFRESH_CADENCES)[number];

// =============================================================
// TRACKER AND DOCUMENTS
// =============================================================

export const TRANSFORMATIONS = ['verbatim', 'reordered', 'rephrased'] as const;
export type Transformation = (typeof TRANSFORMATIONS)[number];

// =============================================================
// COMMERCE
// =============================================================

export const PLAN_KEYS = ['free', 'focus', 'relocate'] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];

export const PRICE_TERMS = ['week', 'month', 'six_month', 'year', 'one_time'] as const;
export type PriceTerm = (typeof PRICE_TERMS)[number];

// =============================================================
// CONSENT
// =============================================================

export const CONSENT_SCOPES = [
  'store_profile',
  'run_searches',
  'store_tracker',
  'generate_documents',
  'email_updates',
] as const;
export type ConsentScope = (typeof CONSENT_SCOPES)[number];

// =============================================================
// SHARED INTERFACES
// =============================================================

/** What a tenant's active plan actually entitles them to. Populated from Plan.features + Subscription. */
export interface EntitlementSet {
  planKey: PlanKey;
  maxSavedSearches: number;
  maxTrackedOpportunities: number;
  dualLaneSearch: boolean;
  documentGeneration: boolean;
  /** Free-plan tenants see exceptional matches masked with an upgrade prompt; paid plans see them unmasked. */
  seeTopMatchesUnblurred: boolean;
}

/** Result of checking a tenant's usage against their EntitlementSet for one metric. */
export interface QuotaCheck {
  metric: string;
  limit: number;
  used: number;
  remaining: number;
  allowed: boolean;
}

/** Provenance/freshness metadata returned by every source connector call. */
export interface FetchMeta {
  queriesIssued: number;
  itemsReturned: number;
  rateLimited: boolean;
  truncated: boolean;
  fetchedAt: string;
  blindSpots: string[];
}

/** Normalized query shape passed into every source connector. */
export interface ConnectorQuery {
  keywords: string[];
  location?: string;
  countryCode?: string;
  limit: number;
}

/** Normalized shape a connector must produce before a RawListing row is written. */
export interface RawListingInput {
  externalId: string;
  payload: unknown;
}
