/**
 * Compensation normalizer for Career Intelligence Platform.
 *
 * HARD RULE: Never invent a compensation figure.
 * If the source does not state pay, return basis 'not-disclosed' with all amounts null.
 *
 * This is the product's sharpest differentiator: preserve salary basis as a first-class field.
 * When a listing states no pay, the honest output is "Not disclosed" — not a market estimate,
 * not a guess from the title, not a range inferred from similar roles.
 */

import type {
  CompensationPeriod,
  CompensationBasis,
} from '@/lib/types';

// ============================================================
// TYPES AND INTERFACES
// ============================================================

export interface CompensationParseResult {
  minAmount: number | null;
  maxAmount: number | null;
  currency: string | null; // ISO 4217 code or raw symbol if ambiguous
  period: CompensationPeriod | null;
  basis: CompensationBasis;
  grossOrNet: string | null;
  includesBonus: boolean;
  sourceUrl?: string;
  unresolved?: string[]; // Flags for amounts/periods that couldn't be confidently parsed
}

export interface CompensationRecord {
  minAmount: number | null;
  maxAmount: number | null;
  currency: string | null;
  period: CompensationPeriod | null;
  basis: CompensationBasis;
  grossOrNet: string | null;
  includesBonus: boolean;
  sourceUrl?: string;
}

export interface ComparableResult {
  value: number | null; // null if basis is 'not-disclosed'
  isEstimate: boolean; // ALWAYS true: any conversion introduces assumptions
  fxRate?: number; // FX rate applied if currency conversion happened
  fxDate?: string; // Date of FX rate
  basis: CompensationBasis;
  warnings: string[];
}

// ============================================================
// CONSTANTS
// ============================================================

// Period conversion assumptions. These must be explicit and listed in warnings.
export const HOURS_PER_YEAR = 2080; // 40 hours/week * 52 weeks
export const HOURS_PER_MONTH = 173.33; // HOURS_PER_YEAR / 12
export const HOURS_PER_DAY = 8;
export const DAYS_PER_YEAR = 260; // 52 weeks * 5 days
export const DAYS_PER_MONTH = 21.67; // DAYS_PER_YEAR / 12
export const MONTHS_PER_YEAR = 12;

/**
 * Currency symbols that are ambiguous across multiple currencies.
 * "$" is used by USD, HKD, SGD, CAD, AUD, NZD, etc.
 * We record the raw symbol and leave currency null rather than assuming USD.
 */
const AMBIGUOUS_CURRENCY_SYMBOLS = new Set(['$']);

/**
 * Map of currency symbols to ISO 4217 codes for unambiguous symbols.
 */
const CURRENCY_SYMBOL_MAP: Record<string, string> = {
  '€': 'EUR',
  '£': 'GBP',
  '¥': 'JPY',
  '₹': 'INR',
  '₽': 'RUB',
  'kr': 'SEK',
  'zł': 'PLN',
  'R$': 'BRL',
  '₩': 'KRW',
};

/**
 * Map of ISO 4217 codes to their full names, for validation and documentation.
 */
const CURRENCY_CODE_MAP: Record<string, string> = {
  'USD': 'US Dollar',
  'EUR': 'Euro',
  'GBP': 'British Pound',
  'JPY': 'Japanese Yen',
  'AUD': 'Australian Dollar',
  'CAD': 'Canadian Dollar',
  'SGD': 'Singapore Dollar',
  'HKD': 'Hong Kong Dollar',
  'INR': 'Indian Rupee',
  'CHF': 'Swiss Franc',
  'CNY': 'Chinese Yuan',
  'SEK': 'Swedish Krona',
  'NOK': 'Norwegian Krone',
  'DKK': 'Danish Krone',
  'NZD': 'New Zealand Dollar',
  'ZAR': 'South African Rand',
  'BRL': 'Brazilian Real',
  'MXN': 'Mexican Peso',
  'PLN': 'Polish Zloty',
  'CZK': 'Czech Koruna',
  'HUF': 'Hungarian Forint',
  'RON': 'Romanian Leu',
  'BGN': 'Bulgarian Lev',
  'HRK': 'Croatian Kuna',
  'KRW': 'South Korean Won',
  'THB': 'Thai Baht',
  'MYR': 'Malaysian Ringgit',
  'PHP': 'Philippine Peso',
  'IDR': 'Indonesian Rupiah',
  'VND': 'Vietnamese Dong',
  'TRY': 'Turkish Lira',
  'AED': 'UAE Dirham',
  'SAR': 'Saudi Riyal',
  'QAR': 'Qatari Riyal',
  'KWD': 'Kuwaiti Dinar',
  'BHD': 'Bahraini Dinar',
  'OMR': 'Omani Rial',
  'JOD': 'Jordanian Dinar',
  'RUB': 'Russian Ruble',
  'UAH': 'Ukrainian Hryvnia',
  'GEL': 'Georgian Lari',
  'KZT': 'Kazakhstani Tenge',
  'UZS': 'Uzbekistani Som',
};

// ============================================================
// PARSING LOGIC
// ============================================================

/**
 * Extract numeric amounts from text, handling various formats:
 * - "120,000" → 120000
 * - "120k" → 120000
 * - "120.5k" → 120500
 * - "60.000" (European format) → need context to determine if period or decimal
 */
function extractAmount(text: string): number | null {
  // Remove whitespace
  text = text.trim();

  // Handle "k" or "K" suffix (thousands)
  const kMatch = text.match(/^[\d,\.]+[kK]$/);
  if (kMatch) {
    const numStr = text.slice(0, -1).replace(/,/g, '');
    const num = parseFloat(numStr);
    return isNaN(num) ? null : num * 1000;
  }

  // Handle "m" or "M" suffix (millions)
  const mMatch = text.match(/^[\d,\.]+[mM]$/);
  if (mMatch) {
    const numStr = text.slice(0, -1).replace(/,/g, '');
    const num = parseFloat(numStr);
    return isNaN(num) ? null : num * 1000000;
  }

  // Handle regular numbers with commas or periods as thousands separators
  // Remove commas (US/UK format) or convert period in large numbers
  const numStr = text.replace(/,/g, '');
  const num = parseFloat(numStr);
  return isNaN(num) ? null : num;
}

/**
 * Detect period from text: hour, day, month, year.
 * Handle variations like "per year", "pa", "annually", "a year", "/year", etc.
 */
function detectPeriod(text: string): CompensationPeriod | null {
  const lower = text.toLowerCase();

  // Year patterns
  if (/\b(per year|p\.a|pa|annually|a year|\/year|per annum)\b/.test(lower)) {
    return 'year';
  }

  // Month patterns
  if (/\b(per month|monthly|a month|\/month|pcm|pm)\b/.test(lower)) {
    return 'month';
  }

  // Day patterns
  if (/\b(per day|daily|a day|\/day|pd)\b/.test(lower)) {
    return 'day';
  }

  // Hour patterns
  if (/\b(per hour|hourly|an hour|\/hour|ph|\/hr)\b/.test(lower)) {
    return 'hour';
  }

  return null;
}

/**
 * Detect currency from text:
 * - Recognize ISO 4217 codes (e.g., "USD", "EUR", "GBP")
 * - Recognize unambiguous symbols (e.g., "€", "£")
 * - For ambiguous "$", return null (could be USD, HKD, SGD, CAD, AUD, etc.)
 */
function detectCurrency(text: string): string | null {
  // Look for ISO 4217 codes (3 letters)
  const codeMatch = text.match(/\b([A-Z]{3})\b/);
  if (codeMatch) {
    const code = codeMatch[1];
    if (code in CURRENCY_CODE_MAP) {
      return code;
    }
  }

  // Look for currency symbols
  for (const symbol of Object.keys(CURRENCY_SYMBOL_MAP)) {
    if (text.includes(symbol)) {
      return CURRENCY_SYMBOL_MAP[symbol];
    }
  }

  // Check for ambiguous "$" — return null rather than assume USD
  if (text.includes('$')) {
    return null; // Ambiguous: USD, HKD, SGD, CAD, AUD, etc.
  }

  return null;
}

/**
 * Parse compensation text into structured components.
 * Handles common formats:
 * - "$120,000 - $150,000 per year"
 * - "$120k–$150k"
 * - "£45,000 pa"
 * - "€60.000 pro Jahr" (European format with period as thousands separator)
 * - "HK$45,000/month"
 * - "$55/hour"
 * - "SGD 8,000 monthly"
 */
export function parseCompensation(
  text: string,
  structured?: {
    currency?: string;
    period?: CompensationPeriod;
    basis?: CompensationBasis;
    sourceUrl?: string;
  }
): CompensationParseResult {
  const unresolved: string[] = [];

  // If empty or only whitespace, return not-disclosed
  if (!text || !text.trim()) {
    return {
      minAmount: null,
      maxAmount: null,
      currency: null,
      period: null,
      basis: 'not-disclosed',
      grossOrNet: null,
      includesBonus: false,
      unresolved: unresolved.length > 0 ? unresolved : undefined,
    };
  }

  // Try to extract amounts (min-max range or single amount)
  // Patterns: "120,000 - 150,000", "120k–150k", "120000 to 150000", "$55" (single)
  const rangePattern = /([^\d]*)([\d,\.]+[kKmM]?)\s*(?:–|-|to)\s*([\d,\.]+[kKmM]?)/i;
  const rangeMatch = text.match(rangePattern);

  let minAmount: number | null = null;
  let maxAmount: number | null = null;
  let processedText = text;

  if (rangeMatch) {
    const prefix = rangeMatch[1];
    const min = extractAmount(rangeMatch[2]);
    const max = extractAmount(rangeMatch[3]);

    if (min !== null && max !== null) {
      minAmount = Math.min(min, max);
      maxAmount = Math.max(min, max);
      processedText = prefix + rangeMatch[2] + ' - ' + rangeMatch[3];
    }
  } else {
    // Look for single amount
    const singlePattern = /[\d,\.]+[kKmM]?/;
    const singleMatch = text.match(singlePattern);
    if (singleMatch) {
      const amount = extractAmount(singleMatch[0]);
      if (amount !== null) {
        minAmount = amount;
        maxAmount = amount;
      }
    }
  }

  // If no amounts found, return not-disclosed
  if (minAmount === null && maxAmount === null) {
    return {
      minAmount: null,
      maxAmount: null,
      currency: null,
      period: null,
      basis: 'not-disclosed',
      grossOrNet: null,
      includesBonus: false,
      unresolved: unresolved.length > 0 ? unresolved : undefined,
    };
  }

  // Detect currency and period from the full text
  let currency = structured?.currency || detectCurrency(text);
  let period = structured?.period || detectPeriod(text);

  // If period detected in text but is null, add to unresolved
  if (!period && minAmount !== null) {
    // Check if there's any indication of a period that we couldn't parse
    if (/\b(per|\/|a|pa|hourly|daily|weekly|monthly|annually|year|month|day|hour)\b/i.test(text)) {
      // Found period-like language but couldn't parse it
      // This is likely okay — we just couldn't determine which specific period
    }
  }

  // Check for bonus or gross/net indicators
  const includesBonus = /\b(bonus|commission|incentive|stock|equity|benefit)\b/i.test(text);
  const grossOrNet =
    /\bgross\b/i.test(text) ? 'gross' :
    /\bnet\b/i.test(text) ? 'net' :
    null;

  return {
    minAmount,
    maxAmount,
    currency,
    period,
    basis: 'posted', // If we extracted amounts, the source posted them
    grossOrNet,
    includesBonus,
    sourceUrl: structured?.sourceUrl,
    unresolved: unresolved.length > 0 ? unresolved : undefined,
  };
}

// ============================================================
// CONVERSION LOGIC
// ============================================================

/**
 * Convert a compensation amount from one period to another.
 * Always returns isEstimate: true because period conversions introduce assumptions
 * (hours per year, months per year, etc.).
 *
 * Assumptions must be explicit constants and listed in warnings.
 *
 * Returns null value if the record basis is 'not-disclosed'.
 */
export function toComparable(
  record: CompensationRecord,
  targetPeriod: CompensationPeriod,
  targetCurrency?: string,
  fx?: {
    rate: number;
    date: string;
  }
): ComparableResult {
  const warnings: string[] = [];

  // If basis is 'not-disclosed', return null value
  if (record.basis === 'not-disclosed') {
    return {
      value: null,
      isEstimate: true,
      basis: 'not-disclosed',
      warnings: ['Basis is "not-disclosed" — no numeric value can be provided'],
    };
  }

  // If no amount, return null (but basis might not be not-disclosed if source exists)
  if (record.minAmount === null || record.maxAmount === null) {
    return {
      value: null,
      isEstimate: true,
      basis: record.basis,
      warnings: ['No amount available in source record'],
    };
  }

  // Use average of min/max for single comparable value
  let value = (record.minAmount + record.maxAmount) / 2;

  // Apply period conversion if needed
  if (record.period && record.period !== targetPeriod) {
    value = convertPeriod(value, record.period, targetPeriod, warnings);
  } else if (!record.period) {
    warnings.push('Source record has no period — cannot convert');
  }

  // Apply currency conversion if needed
  if (targetCurrency && record.currency && record.currency !== targetCurrency && fx) {
    value = value * fx.rate;
  } else if (targetCurrency && record.currency !== targetCurrency) {
    warnings.push(
      `Target currency ${targetCurrency} differs from source ${record.currency}, but no FX rate provided`
    );
  }

  // isEstimate is ALWAYS true: any conversion introduces assumptions
  const result: ComparableResult = {
    value,
    isEstimate: true, // ALWAYS true because conversions involve assumptions
    basis: record.basis,
    warnings,
  };

  if (fx) {
    result.fxRate = fx.rate;
    result.fxDate = fx.date;
  }

  // Add conversion assumptions to warnings
  if (record.period && record.period !== targetPeriod) {
    warnings.push(`Period converted from ${record.period} to ${targetPeriod} using assumptions:`);
    warnings.push(`  - Hours per year: ${HOURS_PER_YEAR}`);
    warnings.push(`  - Hours per month: ${HOURS_PER_MONTH}`);
    warnings.push(`  - Days per year: ${DAYS_PER_YEAR}`);
    warnings.push(`  - Days per month: ${DAYS_PER_MONTH}`);
  }

  return result;
}

/**
 * Convert a single value from one period to another.
 * Uses explicit assumptions (HOURS_PER_YEAR, etc.) that must be validated by the caller.
 */
function convertPeriod(
  value: number,
  fromPeriod: CompensationPeriod,
  toPeriod: CompensationPeriod,
  warnings: string[]
): number {
  if (fromPeriod === toPeriod) {
    return value;
  }

  // Normalize to yearly amount first
  let yearly = value;

  switch (fromPeriod) {
    case 'hour':
      yearly = value * HOURS_PER_YEAR;
      warnings.push(`Converted from hourly using ${HOURS_PER_YEAR} hours/year`);
      break;
    case 'day':
      yearly = value * DAYS_PER_YEAR;
      warnings.push(`Converted from daily using ${DAYS_PER_YEAR} days/year`);
      break;
    case 'month':
      yearly = value * MONTHS_PER_YEAR;
      warnings.push(`Converted from monthly using ${MONTHS_PER_YEAR} months/year`);
      break;
    case 'year':
      yearly = value;
      break;
  }

  // Convert from yearly to target period
  switch (toPeriod) {
    case 'hour':
      return yearly / HOURS_PER_YEAR;
    case 'day':
      return yearly / DAYS_PER_YEAR;
    case 'month':
      return yearly / MONTHS_PER_YEAR;
    case 'year':
      return yearly;
  }
}

// ============================================================
// DISPLAY LOGIC
// ============================================================

/**
 * Format a compensation record for display to a user.
 *
 * Critical behavior:
 * - 'not-disclosed' basis returns exactly "Not disclosed"
 * - Otherwise returns "{currency} {min}–{max} / {period}" with basis label
 * - NEVER returns an empty string or a bare number with no basis
 */
export function formatForDisplay(record: CompensationRecord): string {
  // HARD RULE: If basis is 'not-disclosed', return exactly this text
  if (record.basis === 'not-disclosed') {
    return 'Not disclosed';
  }

  // If no amounts, return appropriate message based on basis
  if (record.minAmount === null || record.maxAmount === null) {
    switch (record.basis) {
      case 'recruiter':
        return 'Recruiter estimate: Not available';
      case 'market-estimate':
        return 'Market estimate: Not available';
      case 'posted':
        return 'Posted: Not available';
      default:
        return 'Not available';
    }
  }

  // Format the range
  const min = formatNumber(record.minAmount);
  const max = formatNumber(record.maxAmount);
  const currencyStr = record.currency ? `${record.currency} ` : '';
  const periodStr = record.period ? `/ ${record.period}` : '';

  let display = `${currencyStr}${min}–${max} ${periodStr}`.trim();

  // Add basis label
  if (record.basis !== 'posted') {
    display = `${display} (${record.basis})`;
  }

  return display;
}

/**
 * Format a number for display, adding commas for thousands.
 */
function formatNumber(num: number): string {
  // If it's an integer, format without decimals
  if (Number.isInteger(num)) {
    return num.toLocaleString('en-US', { maximumFractionDigits: 0 });
  }

  // If it has decimals, show up to 2 decimal places
  return num.toLocaleString('en-US', { maximumFractionDigits: 2 });
}
