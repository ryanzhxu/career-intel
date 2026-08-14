// Seeds the 7 GateRule rows the eligibility gate engine (src/lib/gates/)
// evaluates against. `key` matches the gateRuleKey the evaluators map in
// src/lib/gates/index.ts is keyed by, and `evaluatorKey` records the same
// identifier explicitly so a future rules UI/admin tool can look up which
// evaluator implementation backs a rule without guessing from `key`.
import type { PrismaClient } from '@prisma/client';

const GATE_RULES = [
  {
    key: 'work_authorization',
    label: 'Work Authorization',
    appliesTo: 'jobListing',
    evaluatorKey: 'work_authorization',
    description:
      "Checks the listing's visa sponsorship signal against your declared work authorization for the listing's country. Result is 'unknown' when the listing is silent on sponsorship or you have not declared authorization for that country — never defaulted to pass or fail.",
  },
  {
    key: 'license',
    label: 'Professional License',
    appliesTo: 'jobListing',
    evaluatorKey: 'license',
    description:
      "Checks a required professional license mentioned in the listing against your declared licenses. Result is 'unknown' when the listing does not mention a license requirement.",
  },
  {
    key: 'language',
    label: 'Language Requirement',
    appliesTo: 'jobListing',
    evaluatorKey: 'language',
    description:
      "Checks a required language mentioned in the listing against your declared languages. Result is 'unknown' when the listing does not mention a language requirement.",
  },
  {
    key: 'location',
    label: 'Location',
    appliesTo: 'jobListing',
    evaluatorKey: 'location',
    description:
      "Checks the listing's work arrangement (remote/hybrid/onsite) and country against your declared location limits. Result is 'unknown' when the arrangement can't be determined from the listing.",
  },
  {
    key: 'salary_floor',
    label: 'Salary Floor',
    appliesTo: 'jobListing',
    evaluatorKey: 'salary_floor',
    description:
      "Compares the listing's disclosed compensation against your declared salary floor. Result is 'unknown' when compensation is not disclosed — pay is never estimated to force a comparison.",
  },
  {
    key: 'employment_type',
    label: 'Employment Type',
    appliesTo: 'jobListing',
    evaluatorKey: 'employment_type',
    description:
      "Checks the listing's employment type (permanent/contract/part-time) against your declared preference. Result is 'unknown' when the listing does not specify one.",
  },
  {
    key: 'seniority',
    label: 'Seniority Level',
    appliesTo: 'jobListing',
    evaluatorKey: 'seniority',
    description:
      "Checks the listing's seniority level against your declared preference. Result is 'unknown' when the listing does not specify a level, or the value can't be parsed into a recognized level.",
  },
];

export async function seedGateRules(prisma: PrismaClient) {
  for (const rule of GATE_RULES) {
    await prisma.gateRule.upsert({
      where: { key: rule.key },
      update: {
        label: rule.label,
        appliesTo: rule.appliesTo,
        evaluatorKey: rule.evaluatorKey,
        description: rule.description,
      },
      create: rule,
    });
  }
}
