// THE SINGLE ENCODING CONTRACT for EligibilityDeclaration.value.
//
// Why this file exists: EligibilityDeclaration.value is a plain String column
// in the frozen schema, so the schema says nothing about HOW a value is
// encoded. T-08 (intake, the writer) and T-14 (gates, the reader) were built
// in parallel and each invented its own convention. Both passed all of their
// own tests. The mismatch only surfaced at the seam, and its symptom was
// silent: every gate returned 'unknown', so every job sat in "needs review"
// forever. Nothing crashed. Nothing went red.
//
// Every producer and every consumer of a declaration value MUST go through
// this module. Do not hand-roll a format at a call site.
//
// See src/lib/__tests__/intake-gates-seam.test.ts for the regression test.

export type WorkAuthStatus = 'authorized' | 'needs-sponsorship';
export type Arrangement = 'remote' | 'hybrid' | 'onsite';

export interface WorkAuthValue {
  countryCode: string;
  status: WorkAuthStatus;
}

export interface SalaryFloorValue {
  amount: number;
  currency: string;
  period: 'hour' | 'day' | 'month' | 'year';
}

export interface LocationLimitValue {
  allowedArrangements: Arrangement[];
  allowedCountries: string[];
}

// --- Encoders: intake and any other writer use these -----------------------

export function encodeWorkAuth(v: WorkAuthValue): string {
  return JSON.stringify(v);
}

export function encodeSalaryFloor(v: SalaryFloorValue): string {
  return JSON.stringify(v);
}

export function encodeLocationLimit(v: LocationLimitValue): string {
  return JSON.stringify(v);
}

// Simple list-valued declarations (language, employmentType) are stored as a
// comma-separated string. Kept as-is because both sides already agreed, but
// routed through here so the agreement is explicit rather than coincidental.
export function encodeList(values: string[]): string {
  return values.join(', ');
}

export function decodeList(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

// --- Decoders: gates and any other reader use these ------------------------
// Each returns null on anything it cannot parse. A null MUST be surfaced as
// 'unknown' by the caller — never coerced to pass or fail.

export function decodeWorkAuth(raw: string): WorkAuthValue | null {
  try {
    const p = JSON.parse(raw);
    if (
      p &&
      typeof p.countryCode === 'string' &&
      (p.status === 'authorized' || p.status === 'needs-sponsorship')
    ) {
      return { countryCode: p.countryCode, status: p.status };
    }
  } catch {
    /* fall through */
  }
  return null;
}

export function decodeSalaryFloor(raw: string): SalaryFloorValue | null {
  try {
    const p = JSON.parse(raw);
    if (
      p &&
      typeof p.amount === 'number' &&
      typeof p.currency === 'string' &&
      ['hour', 'day', 'month', 'year'].includes(p.period)
    ) {
      return { amount: p.amount, currency: p.currency, period: p.period };
    }
  } catch {
    /* fall through */
  }
  return null;
}

export function decodeLocationLimit(raw: string): LocationLimitValue | null {
  try {
    const p = JSON.parse(raw);
    if (p && Array.isArray(p.allowedArrangements) && Array.isArray(p.allowedCountries)) {
      return {
        allowedArrangements: p.allowedArrangements,
        allowedCountries: p.allowedCountries,
      };
    }
  } catch {
    /* fall through */
  }
  return null;
}

// Normalizes the free-text work-authorization answers the intake UI collects
// into the canonical status enum. Anything it does not recognize returns null,
// which the caller must treat as "not declared" — never as authorized.
export function normalizeWorkAuthStatus(input: string): WorkAuthStatus | null {
  const s = input.trim().toLowerCase();
  if (!s) return null;
  if (
    s.includes('needs-sponsorship') ||
    s.includes('need sponsorship') ||
    s.includes('needs sponsorship') ||
    s.includes('visa sponsorship') ||
    s.includes('require sponsorship') ||
    s.includes('requires sponsorship')
  ) {
    return 'needs-sponsorship';
  }
  if (
    s.includes('authorized') ||
    s.includes('authorised') ||
    s.includes('citizen') ||
    s.includes('permanent resident') ||
    s === 'any' ||
    s.includes('no sponsorship needed') ||
    s.includes('work permit')
  ) {
    return 'authorized';
  }
  return null;
}
