// Gate: salary_floor
//
// Compares a listing's disclosed compensation against the user's declared
// salary floor. Compensation comes from CompensationRecord rows attached to
// the listing (GateListing.compensationRecords) — this evaluator does not
// parse pay out of free text and NEVER estimates a figure when
// `basis === 'not-disclosed'`. "Not disclosed" always produces 'unknown',
// never a guessed comparison.
//
// Declaration convention (EligibilityDeclaration.type === 'salaryFloor'):
//   value is a JSON string: { "amount": number, "currency": "USD", "period": "year" }
import type { EligibilityDeclaration, EvidenceItem } from '@prisma/client';
import type { GateListing, GateEvalResult } from '../index';

interface SalaryFloorValue {
  amount: number;
  currency: string;
  period: string;
}

function parseSalaryFloorValue(raw: string): SalaryFloorValue | null {
  try {
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.amount === 'number' &&
      typeof parsed?.currency === 'string' &&
      typeof parsed?.period === 'string'
    ) {
      return parsed as SalaryFloorValue;
    }
    return null;
  } catch {
    return null;
  }
}

export function evaluateSalaryFloor(
  listing: GateListing,
  declarations: EligibilityDeclaration[],
  _evidence: EvidenceItem[]
): GateEvalResult {
  const declaration = declarations.find((d) => d.type === 'salaryFloor');
  const floor = declaration ? parseSalaryFloorValue(declaration.value) : null;

  if (!declaration || !floor) {
    return {
      result: 'unknown',
      reason: 'You have not declared a minimum salary floor. Missing from your profile.',
      evidenceRefs: [],
    };
  }

  const disclosed = (listing.compensationRecords ?? []).find(
    (c) => c.basis !== 'not-disclosed' && (c.minAmount != null || c.maxAmount != null)
  );

  if (!disclosed) {
    return {
      result: 'unknown',
      reason:
        'This listing does not disclose compensation, so we cannot compare it to your declared salary floor. We do not estimate pay. Missing from the listing.',
      evidenceRefs: [declaration.id],
    };
  }

  if (disclosed.currency !== floor.currency || disclosed.period !== floor.period) {
    return {
      result: 'unknown',
      reason: `This listing's disclosed compensation is in ${disclosed.currency ?? 'an unspecified currency'} per ${disclosed.period ?? 'an unspecified period'}, which cannot be directly compared to your declared floor of ${floor.amount} ${floor.currency} per ${floor.period} without currency/period conversion. Missing from the listing.`,
      evidenceRefs: [declaration.id],
    };
  }

  const offeredAmount = disclosed.minAmount ?? disclosed.maxAmount!;

  if (offeredAmount >= floor.amount) {
    return {
      result: 'pass',
      reason: `This listing's disclosed compensation (${offeredAmount} ${disclosed.currency} per ${disclosed.period}) meets your declared floor of ${floor.amount} ${floor.currency} per ${floor.period}.`,
      evidenceRefs: [declaration.id],
    };
  }

  return {
    result: 'fail',
    reason: `This listing's disclosed compensation (${offeredAmount} ${disclosed.currency} per ${disclosed.period}) is below your declared floor of ${floor.amount} ${floor.currency} per ${floor.period}.`,
    evidenceRefs: [declaration.id],
  };
}
