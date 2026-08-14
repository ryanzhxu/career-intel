import type { Source } from '@prisma/client';

/**
 * Normalize a string for deduplication: lowercase, trim, collapse whitespace, strip punctuation.
 * This ensures deterministic deduplication keys regardless of formatting differences.
 */
function slug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, ' ') // replace punctuation with spaces (preserve word boundaries)
    .replace(/\s+/g, ' ') // collapse multiple spaces into one
    .trim(); // final trim
}

export interface DedupeKeyInput {
  companyName: string;
  title: string;
  locationText?: string | null;
  requisitionId?: string | null;
}

/**
 * Build a deterministic deduplication key for a job listing.
 *
 * Key components (in order):
 * 1. Company name (slugified) — ensures different companies don't collide
 * 2. Job title (slugified) — different jobs at same company are distinct
 * 3. Location (slugified, defaults to empty string) — same title at different locations are distinct
 * 4. Requisition ID (if present) — source-assigned ID for dedup within company/title/location
 *
 * Requisition ID is placed last because it is often absent; the key is still meaningful
 * without it (company + title + location is almost always unique). If present, it adds
 * precision for sources that track the same role across multiple hiring rounds.
 *
 * This key ensures that:
 * - Two jobs with the same title at the same company but different locations are NOT merged
 * - The same job from different sources (with same company/title/location) WILL be deduplicated
 * - Requisition ID acts as a tiebreaker when sources explicitly track versions
 */
export function buildDedupeKey(input: DedupeKeyInput): string {
  const company = slug(input.companyName);
  const title = slug(input.title);
  const location = slug(input.locationText ?? '');
  const reqId = input.requisitionId ?? '';

  return `${company}|${title}|${location}|${reqId}`;
}

/**
 * Given two candidate sources for the same listing, determine which is canonical.
 *
 * Canonical priority (highest to lowest):
 * 1. A company's own job board / career site (direct postings)
 * 2. Major authorized partnerships (e.g., LinkedIn, official APIs)
 * 3. Aggregators (e.g., LinkedIn Job Feed, Indeed, etc.)
 *
 * This rule ensures the user sees the original source, which typically has:
 * - The most complete and accurate job description
 * - Direct apply links (better than "view on aggregator")
 * - Fresher metadata and requirements
 *
 * For sources not explicitly prioritized below, assume aggregator-level authority.
 */
export function preferCanonical(a: Source, b: Source): Source {
  // Define canonical priority. Higher number = higher priority.
  const priority: Record<string, number> = {
    // Company own postings (direct)
    'anthropic-careers': 100,
    'stripe-careers': 100,
    'figma-careers': 100,

    // Authorized partnerships / official APIs
    greenhouse: 90,
    lever: 85,
    usajobs: 80, // US government source

    // Aggregators (lowest priority)
    linkedin: 10,
    indeed: 10,
    generic: 5,
  };

  const priorityA = priority[a.key] ?? 5;
  const priorityB = priority[b.key] ?? 5;

  if (priorityA === priorityB) {
    // If priorities are equal, prefer the one that was added to source registry first
    // (tiebreaker: use the one with earlier createdAt)
    return a.createdAt <= b.createdAt ? a : b;
  }

  return priorityA > priorityB ? a : b;
}
