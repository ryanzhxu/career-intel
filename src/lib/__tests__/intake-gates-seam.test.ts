// Integration test across the T-08 (intake) → T-14 (gates) seam.
//
// EligibilityDeclaration.value is a plain String column, so the schema alone
// does not say HOW a value is encoded. T-08 and T-14 were built in parallel
// and each picked its own convention. Neither task's own tests can catch a
// mismatch, because each is internally consistent — the failure only appears
// when real intake output is fed to the real gate engine.
//
// A mismatch here is invisible and severe: every gate returns 'unknown', so
// every job lands in "needs review" forever. Nothing crashes and no test goes
// red — the product just silently stops being able to say "eligible".
import { describe, it, expect } from 'vitest';
import { deriveDeclarations } from '@/lib/intake';
import { evaluateAll } from '@/lib/gates';

describe('intake → gates seam', () => {
  it('declarations written by intake are readable by the gate engine', () => {
    const declarations = deriveDeclarations({
      currentCountry: 'HK',
      currentRole: 'Software Engineer',
      yearsExperience: 6,
      goal: 'relocation_only',
      originCountry: 'HK',
      targetCountries: ['US'],
      targetRoleFamily: 'Software Engineer',
      targetSeniority: 'senior',
      workAuthorizationPerCountry: { US: 'needs-sponsorship' },
      languages: ['English'],
      salaryFloor: 100000,
      salaryCurrency: 'USD',
      employmentTypes: ['full-time'],
      locationLimits: ['US'],
    });

    const workAuth = declarations.filter((d) => d.type === 'workAuth');
    expect(workAuth.length).toBeGreaterThan(0);

    const listing = {
      id: 'listing-1',
      title: 'Senior Engineer',
      companyName: 'Example Co',
      countryCode: 'US',
      locationText: 'New York, NY',
      descriptionText: 'We build great software.',
      employmentType: 'full-time',
      seniority: 'senior',
      compensationRecords: [],
    } as unknown as Parameters<typeof evaluateAll>[0];

    const gateDeclarations = declarations.map((d, i) => ({
      id: `decl-${i}`,
      type: d.type,
      value: d.value,
    })) as unknown as Parameters<typeof evaluateAll>[1];

    const { evaluations } = evaluateAll(listing, gateDeclarations, []);

    const wa = evaluations.find((e) => e.gateRuleKey === 'work_authorization');
    expect(wa).toBeDefined();

    // The user DID declare work authorization for the listing's country.
    // So the gate must not claim the declaration is missing from the profile.
    // If the encodings disagree, the gate cannot see the declaration at all
    // and reports a profile gap that does not exist.
    expect(wa!.reason).not.toMatch(/have not declared/i);
  });
});
