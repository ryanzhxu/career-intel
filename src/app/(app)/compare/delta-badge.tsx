'use client'

/**
 * DeltaBadge — renders exactly one local-vs-relocation delta value.
 *
 * Replicates ConfidenceBadge's color-not-only pattern
 * (src/components/trust/confidence-badge.tsx): color is never the only
 * signal. Every rendered delta pairs an arrow icon (direction) with a full
 * text label describing what the number means, using the Comparative
 * Analysis Dashboard tokens (--positive-color/--negative-color/
 * --neutral-color/--comparison-gap/--arrow-size/--badge-padding) from
 * design-system/README.md.
 *
 * The three `kind`s below map 1:1 onto DualLaneDeltas from
 * src/lib/search/dual-lane.ts:
 *  - 'listings'     <- deltas.listingsCountDelta (always a number)
 *  - 'eligibleRate'  <- deltas.eligibleRateDelta (null if either lane has 0 listings)
 *  - 'compensation' <- deltas.compensation (medianAmountDelta/basis/currency/comparable)
 *
 * When a value is null / not comparable, this NEVER falls back to a bare
 * icon or an empty badge — it always renders an explanatory text label
 * instead of a number, per dual-lane.ts's own comment on `comparable`.
 */

import { ArrowUp, ArrowDown, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { MedianBasis } from '@/lib/search/dual-lane'

type Direction = 'positive' | 'negative' | 'neutral'

export function directionOf(value: number): Direction {
  if (value > 0) return 'positive'
  if (value < 0) return 'negative'
  return 'neutral'
}

function colorClassFor(direction: Direction): string {
  if (direction === 'positive') return 'text-positive'
  if (direction === 'negative') return 'text-negative'
  return 'text-neutral'
}

function DirectionIcon({ direction }: { direction: Direction }) {
  const Icon = direction === 'positive' ? ArrowUp : direction === 'negative' ? ArrowDown : Minus
  return (
    <Icon
      aria-hidden="true"
      className="shrink-0"
      style={{ width: 'var(--arrow-size)', height: 'var(--arrow-size)' }}
    />
  )
}

// ---------------------------------------------------------------------------
// Pure formatters — exported so they can be unit-tested directly (no
// hand-simulated fixtures, no rendering required).
// ---------------------------------------------------------------------------

export function formatListingsDelta(value: number): string {
  if (value === 0) return 'No difference in listings count between lanes'
  const sign = value > 0 ? '+' : ''
  return `${sign}${value} listing${Math.abs(value) === 1 ? '' : 's'} in relocation lane vs local`
}

export function formatEligibleRateDelta(value: number): string {
  const points = Math.round(value * 100)
  if (points === 0) return 'No difference in eligible rate between lanes'
  const sign = points > 0 ? '+' : ''
  return `${sign}${points} percentage point${Math.abs(points) === 1 ? '' : 's'} eligible in relocation lane vs local`
}

export function formatCompensationDelta(value: number, currency: string, basis: MedianBasis): string {
  const sign = value > 0 ? '+' : value < 0 ? '-' : ''
  const amount = Math.abs(value).toLocaleString(undefined, { maximumFractionDigits: 0 })
  const basisLabel = basis === 'mixed' ? 'mixed posted/recruiter figures' : `${basis} figures`
  return `${sign}${amount} ${currency} median compensation (${basisLabel}) in relocation lane vs local`
}

/** CompensationStats is imported structurally (not by name) to avoid coupling this file to more of dual-lane.ts than it needs. */
interface CompensationStatsLite {
  medianAmount: number | null
  currency: string | null
}

/**
 * Explains WHY a compensation delta is not comparable, reading the two
 * lanes' own compensation stats rather than guessing. Mirrors the exact two
 * reasons DualLaneDeltas.compensation.comparable can be false (see
 * buildDeltas in src/lib/search/dual-lane.ts): insufficient disclosed data
 * on one/both sides, or the two medians being in different currencies.
 */
export function describeCompensationIncomparability(
  local: CompensationStatsLite,
  relocation: CompensationStatsLite
): string {
  if (local.medianAmount === null || relocation.medianAmount === null) {
    return 'Not enough disclosed compensation data in one or both lanes to compute a comparable median.'
  }
  if (local.currency !== relocation.currency) {
    return `Local median is in ${local.currency ?? 'an unknown currency'}, relocation median is in ${relocation.currency ?? 'an unknown currency'} — not directly comparable.`
  }
  return 'Compensation medians are not directly comparable.'
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

type DeltaBadgeProps =
  | {
      kind: 'listings'
      /** deltas.listingsCountDelta — never null, LaneStats always has a count. */
      value: number
      className?: string
    }
  | {
      kind: 'eligibleRate'
      /** deltas.eligibleRateDelta as a fraction (0.12 = 12 points); null if either lane returned zero listings. */
      value: number | null
      className?: string
    }
  | {
      kind: 'compensation'
      /** deltas.compensation.medianAmountDelta; null whenever comparable is false. */
      value: number | null
      comparable: boolean
      currency: string | null
      basis: MedianBasis
      /** Text shown instead of a number when comparable is false — see describeCompensationIncomparability. */
      incomparableReason: string
      className?: string
    }

function NotComparableBadge({ text, className }: { text: string; className?: string }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-neutral', className)}
      style={{ padding: 'var(--badge-padding)' }}
    >
      <Minus aria-hidden="true" className="shrink-0" style={{ width: 'var(--arrow-size)', height: 'var(--arrow-size)' }} />
      <span>{text}</span>
    </span>
  )
}

export function DeltaBadge(props: DeltaBadgeProps) {
  if (props.kind === 'compensation') {
    if (!props.comparable || props.value === null) {
      return <NotComparableBadge text={props.incomparableReason} className={props.className} />
    }
    const direction = directionOf(props.value)
    const label = formatCompensationDelta(props.value, props.currency ?? '', props.basis)
    return (
      <span
        className={cn('inline-flex items-center gap-1.5 rounded-md text-sm font-medium', colorClassFor(direction), props.className)}
        style={{ padding: 'var(--badge-padding)' }}
      >
        <DirectionIcon direction={direction} />
        <span>{label}</span>
      </span>
    )
  }

  if (props.value === null) {
    const text =
      props.kind === 'eligibleRate'
        ? 'Eligible rate comparison unavailable — one or both lanes returned zero listings'
        : 'Comparison unavailable'
    return <NotComparableBadge text={text} className={props.className} />
  }

  const direction = directionOf(props.value)
  const label = props.kind === 'listings' ? formatListingsDelta(props.value) : formatEligibleRateDelta(props.value)

  return (
    <span
      className={cn('inline-flex items-center gap-1.5 rounded-md text-sm font-medium', colorClassFor(direction), props.className)}
      style={{ padding: 'var(--badge-padding)' }}
    >
      <DirectionIcon direction={direction} />
      <span>{label}</span>
    </span>
  )
}
