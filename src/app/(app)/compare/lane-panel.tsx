/**
 * LanePanel — renders ONE lane's LaneStats (src/lib/search/dual-lane.ts).
 *
 * Structurally this component only ever knows about a single lane; it never
 * receives both lanes at once and never builds a merged list. compare-form.tsx
 * renders this twice (once for `local`, once for `relocation`) as two
 * separate sibling elements with --comparison-gap between them.
 */
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import type { LaneStats, CompensationStats } from '@/lib/search/dual-lane'

const BASIS_LABELS: Record<string, string> = {
  posted: 'Posted',
  recruiter: 'Recruiter-provided',
  'market-estimate': 'Market estimate',
  'not-disclosed': 'Not disclosed',
}

/** Pure, exported so it can be unit-tested directly against real CompensationStats values from computeCompensationStats(). */
export function formatMedianCompensationText(compensation: CompensationStats): string {
  if (compensation.medianAmount === null) {
    return 'Insufficient data for a median (fewer than 2 disclosed figures in one currency).'
  }
  const amount = compensation.medianAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })
  const amountLabel = compensation.currency ? `${amount} ${compensation.currency}` : `${amount} (currency not stated)`
  const basisPhrase =
    compensation.medianBasis === 'mixed'
      ? 'posted/recruiter figures'
      : `${BASIS_LABELS[compensation.medianBasis]?.toLowerCase() ?? compensation.medianBasis} figures`
  return `${amountLabel} — median of ${basisPhrase} only`
}

interface LanePanelProps {
  /** Human label for this single lane, e.g. "Local" or "Relocation". */
  title: string
  stats: LaneStats
}

export function LanePanel({ title, stats }: LanePanelProps) {
  const { gatePassRate, compensation } = stats

  return (
    <Card className="p-6">
      <CardHeader className="px-0 pt-0">
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="px-0 space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Listings found</p>
          <p className="text-2xl font-bold">{stats.listingsCount}</p>
        </div>

        <div>
          <p className="text-sm font-medium mb-2">Eligibility gate results</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Eligible</dt>
              <dd className="font-medium">{gatePassRate.eligible}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Blocked</dt>
              <dd className="font-medium">{gatePassRate.blocked}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Needs review</dt>
              <dd className="font-medium">{gatePassRate.needsReview}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Total assessed</dt>
              <dd className="font-medium">{gatePassRate.total}</dd>
            </div>
          </dl>
        </div>

        <div>
          <p className="text-sm font-medium mb-2">Compensation disclosure</p>
          <ul className="space-y-1 text-sm">
            {Object.entries(compensation.basisDistribution).map(([basis, count]) => (
              <li key={basis} className="flex justify-between">
                <span className="text-muted-foreground">{BASIS_LABELS[basis] ?? basis}</span>
                <span className="font-medium">{count}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 pt-3 border-t text-sm">
            <span className="font-medium">{formatMedianCompensationText(compensation)}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
