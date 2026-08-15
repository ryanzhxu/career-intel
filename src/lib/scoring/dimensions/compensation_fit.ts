// Dimension: compensation_fit
//
// value is 0-100 and is meaningful ONLY within this dimension.
//
// HARD RULE (see src/lib/normalize/compensation.ts and AGENTS.md): never
// estimate compensation to produce a number. If the listing's compensation
// basis is 'not-disclosed' (or no CompensationRecord exists at all), or the
// user has no declared salary floor, or the two sides are in units that
// cannot be compared without a currency/period conversion, this dimension
// is 'absent' — never a guessed midpoint, never a converted-with-assumptions
// figure standing in for a real comparison.
import { decodeSalaryFloor } from '@/lib/declarations';
import type { DimensionInput, DimensionResult } from './types';
import { clamp } from './types';

function absent(explanation: string): DimensionResult {
  return { dimension: 'compensation_fit', value: 0, confidence: 'low', basis: 'absent', explanation };
}

export function scoreCompensationFit(input: DimensionInput): DimensionResult {
  const disclosed = (input.listing.compensationRecords ?? []).find(
    (c) => c.basis !== 'not-disclosed' && (c.minAmount != null || c.maxAmount != null)
  );

  if (!disclosed) {
    return absent(
      'This listing does not disclose compensation. Missing from the listing — we do not estimate pay to fill this in.'
    );
  }

  const declaration = input.declarations.find((d) => d.type === 'salaryFloor');
  const floor = declaration ? decodeSalaryFloor(declaration.value) : null;

  if (!floor) {
    return absent('You have not declared a minimum salary floor. Missing from your profile.');
  }

  if (disclosed.currency !== floor.currency || disclosed.period !== floor.period) {
    return absent(
      `This listing discloses pay in ${disclosed.currency ?? 'an unspecified currency'} per ${disclosed.period ?? 'an unspecified period'}, which differs from your declared floor's ${floor.currency} per ${floor.period}. We do not convert currencies or periods to force a comparison.`
    );
  }

  const offered = disclosed.minAmount ?? disclosed.maxAmount!;
  const ratio = offered / floor.amount;
  const value = clamp(Math.round(ratio * 50), 0, 100);
  // The employer's own posted figure is more trustworthy than a recruiter
  // estimate or a market estimate of what the role probably pays.
  const confidence = disclosed.basis === 'posted' ? 'high' : 'medium';

  return {
    dimension: 'compensation_fit',
    value,
    confidence,
    basis: 'declared',
    explanation: `This listing discloses ${offered} ${disclosed.currency} per ${disclosed.period} (${disclosed.basis}), compared to your declared floor of ${floor.amount} ${floor.currency} per ${floor.period}.`,
  };
}
