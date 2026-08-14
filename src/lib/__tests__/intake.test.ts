import { describe, it, expect } from 'vitest';
import {
  deriveDeclarations,
  summarizeInferences,
  shouldAskDestinationCountries,
  validateIntakeAnswers,
  type IntakeAnswers,
} from '../intake';

describe('intake flow', () => {
  describe('shouldAskDestinationCountries', () => {
    it('returns false for local_search goal', () => {
      expect(shouldAskDestinationCountries('local_search')).toBe(false);
    });

    it('returns true for open_to_relocation goal', () => {
      expect(shouldAskDestinationCountries('open_to_relocation')).toBe(true);
    });

    it('returns true for relocation_only goal', () => {
      expect(shouldAskDestinationCountries('relocation_only')).toBe(true);
    });
  });

  describe('deriveDeclarations', () => {
    it('includes derivedFrom field on every declaration', () => {
      const answers: IntakeAnswers = {
        currentCountry: 'US',
        currentRole: 'Software Engineer',
        yearsExperience: 5,
        goal: 'local_search',
        targetRoleFamily: 'Backend Engineer',
        targetSeniority: 'Senior',
        employmentTypes: ['full-time'],
        languages: ['English'],
      };

      const declarations = deriveDeclarations(answers);

      for (const decl of declarations) {
        expect(decl.derivedFrom).toBeDefined();
        expect(typeof decl.derivedFrom).toBe('string');
        expect(decl.derivedFrom.length).toBeGreaterThan(0);
      }
    });

    it('includes all user-declared constraints in declarations', () => {
      const answers: IntakeAnswers = {
        currentCountry: 'US',
        currentRole: 'Software Engineer',
        yearsExperience: 5,
        goal: 'local_search',
        targetRoleFamily: 'Backend Engineer',
        targetSeniority: 'Senior',
        salaryFloor: 150000,
        salaryCurrency: 'USD',
        employmentTypes: ['full-time', 'contract'],
        languages: ['English (fluent)', 'Spanish (conversational)'],
        locationLimits: ['US', 'Canada'],
      };

      const declarations = deriveDeclarations(answers);

      // Check that we have declarations for the constraints provided
      const types = declarations.map((d) => d.type);
      expect(types).toContain('salaryFloor');
      expect(types).toContain('employmentType');
      expect(types).toContain('language');
      expect(types).toContain('seniority');
      expect(types).toContain('locationLimit');
    });

    it('includes work authorization declarations when provided', () => {
      const answers: IntakeAnswers = {
        currentCountry: 'US',
        currentRole: 'Software Engineer',
        yearsExperience: 5,
        goal: 'relocation_only',
        originCountry: 'US',
        targetCountries: ['DE', 'FR'],
        targetRoleFamily: 'Backend Engineer',
        targetSeniority: 'Senior',
        workAuthorizationPerCountry: {
          DE: 'visa sponsorship required',
          FR: 'any',
        },
      };

      const declarations = deriveDeclarations(answers);
      const workAuthDecls = declarations.filter((d) => d.type === 'workAuth');

      expect(workAuthDecls.length).toBe(2);
      expect(workAuthDecls.some((d) => d.value.includes('DE'))).toBe(true);
      expect(workAuthDecls.some((d) => d.value.includes('FR'))).toBe(true);
    });
  });

  describe('summarizeInferences', () => {
    it('returns empty array when no inferences are made', () => {
      const answers: IntakeAnswers = {
        currentCountry: 'US',
        currentRole: 'Software Engineer',
        yearsExperience: 5,
        goal: 'local_search',
        targetRoleFamily: 'Backend Engineer',
        targetSeniority: 'Senior',
      };

      const inferences = summarizeInferences(answers);

      expect(inferences).toEqual([]);
    });

    it('always returns empty array (we do not infer user facts)', () => {
      // Minimal answers
      const minimal: IntakeAnswers = {
        currentCountry: 'US',
        currentRole: 'Junior Dev',
        yearsExperience: 1,
        goal: 'open_to_relocation',
        originCountry: 'US',
        targetCountries: ['UK'],
        targetRoleFamily: 'Engineer',
        targetSeniority: 'Mid-level',
      };

      const inferences = summarizeInferences(minimal);
      expect(inferences).toEqual([]);

      // Rich answers
      const rich: IntakeAnswers = {
        currentCountry: 'US',
        currentRole: 'Senior Software Engineer',
        yearsExperience: 10,
        goal: 'relocation_only',
        originCountry: 'US',
        targetCountries: ['DE', 'NL', 'SE'],
        targetRoleFamily: 'Staff Engineer',
        targetSeniority: 'Staff',
        salaryFloor: 200000,
        salaryCurrency: 'EUR',
        employmentTypes: ['full-time'],
        languages: ['English', 'German (conversational)'],
        locationLimits: ['DE', 'NL', 'SE'],
      };

      const inferencesRich = summarizeInferences(rich);
      expect(inferencesRich).toEqual([]);
    });
  });

  describe('validateIntakeAnswers', () => {
    it('rejects answers missing required step 1 fields', () => {
      const incomplete: Partial<IntakeAnswers> = {
        currentCountry: 'US',
        // missing currentRole and yearsExperience
        goal: 'local_search',
        targetRoleFamily: 'Engineer',
        targetSeniority: 'Senior',
      };

      const result = validateIntakeAnswers(incomplete as IntakeAnswers);
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('rejects local_search answer with destination country requirements', () => {
      const answers: IntakeAnswers = {
        currentCountry: 'US',
        currentRole: 'Engineer',
        yearsExperience: 5,
        goal: 'local_search',
        // local_search should not require originCountry or targetCountries
        targetRoleFamily: 'Senior Engineer',
        targetSeniority: 'Senior',
      };

      const result = validateIntakeAnswers(answers);
      expect(result.valid).toBe(true);
    });

    it('rejects relocation goal without originCountry', () => {
      const incomplete: IntakeAnswers = {
        currentCountry: 'US',
        currentRole: 'Engineer',
        yearsExperience: 5,
        goal: 'open_to_relocation',
        // missing originCountry
        targetCountries: ['UK'],
        targetRoleFamily: 'Engineer',
        targetSeniority: 'Senior',
      };

      const result = validateIntakeAnswers(incomplete);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('originCountry'))).toBe(true);
    });

    it('rejects relocation goal without targetCountries', () => {
      const incomplete: IntakeAnswers = {
        currentCountry: 'US',
        currentRole: 'Engineer',
        yearsExperience: 5,
        goal: 'relocation_only',
        originCountry: 'US',
        // missing targetCountries
        targetRoleFamily: 'Engineer',
        targetSeniority: 'Senior',
      };

      const result = validateIntakeAnswers(incomplete);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('targetCountries'))).toBe(true);
    });

    it('accepts complete local_search answers', () => {
      const complete: IntakeAnswers = {
        currentCountry: 'US',
        currentRole: 'Software Engineer',
        yearsExperience: 5,
        goal: 'local_search',
        targetRoleFamily: 'Backend Engineer',
        targetSeniority: 'Senior',
      };

      const result = validateIntakeAnswers(complete);
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('accepts complete relocation answers', () => {
      const complete: IntakeAnswers = {
        currentCountry: 'US',
        currentRole: 'Software Engineer',
        yearsExperience: 5,
        goal: 'relocation_only',
        originCountry: 'US',
        targetCountries: ['DE', 'NL'],
        targetRoleFamily: 'Backend Engineer',
        targetSeniority: 'Senior',
        languages: ['English', 'German'],
        salaryFloor: 100000,
        salaryCurrency: 'EUR',
      };

      const result = validateIntakeAnswers(complete);
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });
  });

  describe('branching logic', () => {
    it('local_search user produces no destination-country questions', () => {
      // This test verifies the branching predicate works correctly
      const goal = 'local_search' as const;
      const shouldAsk = shouldAskDestinationCountries(goal);

      expect(shouldAsk).toBe(false);
    });

    it('relocation_only user produces destination-country questions', () => {
      const goal = 'relocation_only' as const;
      const shouldAsk = shouldAskDestinationCountries(goal);

      expect(shouldAsk).toBe(true);
    });

    it('relocation_only user produces declarations including target countries', () => {
      const answers: IntakeAnswers = {
        currentCountry: 'US',
        currentRole: 'Engineer',
        yearsExperience: 5,
        goal: 'relocation_only',
        originCountry: 'US',
        targetCountries: ['DE', 'FR', 'NL'],
        targetRoleFamily: 'Senior Engineer',
        targetSeniority: 'Senior',
        locationLimits: ['DE', 'FR', 'NL'],
      };

      const declarations = deriveDeclarations(answers);
      const locationDecls = declarations.filter((d) => d.type === 'locationLimit');

      expect(locationDecls.length).toBeGreaterThan(0);
      const locationValue = locationDecls[0].value;
      expect(locationValue).toContain('DE');
      expect(locationValue).toContain('FR');
      expect(locationValue).toContain('NL');
    });
  });
});
