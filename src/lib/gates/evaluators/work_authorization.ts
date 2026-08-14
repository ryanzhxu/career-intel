// Gate: work_authorization
//
// THE CORE OF THE PRODUCT. Matches the listing's visa-sponsorship signal
// (parsed from descriptionText — JobListing has no structured sponsorship
// field) against the user's declared work authorization for the listing's
// country.
//
// Declaration convention (EligibilityDeclaration.type === 'workAuth'):
//   value is a JSON string: { "countryCode": "US", "status": "authorized" | "needs-sponsorship" }
//   "authorized"        = citizen, permanent resident, or otherwise already
//                          legally able to work there without the employer
//                          sponsoring anything.
//   "needs-sponsorship" = the user needs the employer to sponsor a work visa.
//
// HARD RULE: if the listing says nothing about sponsorship, the result is
// 'unknown' — never 'pass', never 'fail'. Collapsing that ambiguity into a
// guess is exactly the behavior this evaluator exists to prevent.
import type { EligibilityDeclaration, EvidenceItem } from '@prisma/client';
import type { GateListing, GateEvalResult } from '../index';

type SponsorshipSignal = 'no-sponsorship' | 'sponsorship-available' | 'silent';

const NO_SPONSORSHIP_PATTERNS = [
  /no (?:visa )?sponsorship/i,
  /not (?:able|eligible) to sponsor/i,
  /unable to sponsor/i,
  /does not sponsor/i,
  /will not sponsor/i,
  /cannot sponsor/i,
  /without sponsorship/i,
];

const SPONSORSHIP_AVAILABLE_PATTERNS = [
  /sponsorship (?:is |are )?available/i,
  /will sponsor/i,
  /we sponsor/i,
  /visa sponsorship (?:provided|offered)/i,
  /open to sponsoring/i,
];

function detectSponsorshipSignal(descriptionText: string | null): SponsorshipSignal {
  const text = descriptionText ?? '';
  if (NO_SPONSORSHIP_PATTERNS.some((p) => p.test(text))) return 'no-sponsorship';
  if (SPONSORSHIP_AVAILABLE_PATTERNS.some((p) => p.test(text))) return 'sponsorship-available';
  return 'silent';
}

interface WorkAuthValue {
  countryCode: string;
  status: 'authorized' | 'needs-sponsorship';
}

function parseWorkAuthValue(raw: string): WorkAuthValue | null {
  try {
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.countryCode === 'string' &&
      (parsed.status === 'authorized' || parsed.status === 'needs-sponsorship')
    ) {
      return parsed as WorkAuthValue;
    }
    return null;
  } catch {
    return null;
  }
}

export function evaluateWorkAuthorization(
  listing: GateListing,
  declarations: EligibilityDeclaration[],
  _evidence: EvidenceItem[]
): GateEvalResult {
  if (!listing.countryCode) {
    return {
      result: 'unknown',
      reason:
        'This listing does not specify a country, so we cannot match it against your declared work authorization. Missing from the listing.',
      evidenceRefs: [],
    };
  }

  const workAuthDeclarations = declarations
    .filter((d) => d.type === 'workAuth')
    .map((d) => ({ declaration: d, parsed: parseWorkAuthValue(d.value) }))
    .filter(
      (d): d is { declaration: EligibilityDeclaration; parsed: WorkAuthValue } => d.parsed !== null
    );

  const match = workAuthDeclarations.find((d) => d.parsed.countryCode === listing.countryCode);

  if (!match) {
    return {
      result: 'unknown',
      reason: `You have not declared your work authorization status for ${listing.countryCode}. Missing from your profile.`,
      evidenceRefs: [],
    };
  }

  if (match.parsed.status === 'authorized') {
    return {
      result: 'pass',
      reason: `You declared you are authorized to work in ${listing.countryCode} without sponsorship, so this listing's sponsorship policy does not affect your eligibility.`,
      evidenceRefs: [match.declaration.id],
    };
  }

  // From here, the user declared they need sponsorship — the listing's
  // sponsorship signal is what decides pass / fail / unknown.
  const signal = detectSponsorshipSignal(listing.descriptionText);

  if (signal === 'no-sponsorship') {
    return {
      result: 'fail',
      reason: `This listing states no visa sponsorship is available, and you declared that you need sponsorship to work in ${listing.countryCode}.`,
      evidenceRefs: [match.declaration.id],
    };
  }

  if (signal === 'sponsorship-available') {
    return {
      result: 'pass',
      reason: `This listing states visa sponsorship is available, matching your declared need for sponsorship in ${listing.countryCode}.`,
      evidenceRefs: [match.declaration.id],
    };
  }

  // signal === 'silent' — the listing says nothing either way. This is the
  // critical case: never default this to 'pass' or 'fail'.
  return {
    result: 'unknown',
    reason: `This listing does not say anything about visa sponsorship, and you declared that you need sponsorship to work in ${listing.countryCode}. We cannot confirm eligibility either way. Missing from the listing.`,
    evidenceRefs: [match.declaration.id],
  };
}
