'use client'

/**
 * CorridorPanel — relocation corridor guidance for a dual-lane search's
 * relocation lane, fetched from the real GET /api/corridor
 * (src/app/api/corridor/route.ts) after a successful dual-lane search.
 *
 * This is a bespoke display, NOT <ProvenanceFooter> — ProvenanceFooter
 * assumes a non-null date, and CorridorRouteSchema.sourcePublishedAt is
 * genuinely nullable (see src/lib/contracts/corridor.ts). A null date here
 * means "no publish date was visible on the source page," and this
 * component renders that literal fact — never an empty string, never a
 * substitute date (see formatSourcePublishedAt below).
 */
import { useEffect, useState } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { NotLegalAdvice } from '@/components/trust/not-legal-advice'
import type { CorridorResponse } from '@/lib/contracts/corridor'

/** Pure, exported so the null-date rule can be unit-tested without rendering. */
export function formatSourcePublishedAt(sourcePublishedAt: string | null): string {
  if (sourcePublishedAt === null) return 'No publish date shown on source'
  return `Published ${sourcePublishedAt}`
}

interface CorridorPanelProps {
  /** Local lane's countryCode. Undefined when the local lane didn't supply one — there is then no honest origin to look up (matches dual-lane.ts's own corridor-null behavior), so this component does not call the API at all in that case. */
  originCountry?: string
  destinationCountry: string
}

export function CorridorPanel({ originCountry, destinationCountry }: CorridorPanelProps) {
  const [data, setData] = useState<CorridorResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    // No origin country -> nothing to fetch. All render branches below are
    // already gated on `originCountry &&`, so any stale data/error/loading
    // state from a previous origin simply won't be shown.
    if (!originCountry) {
      return
    }

    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams({
          originCountry: originCountry as string,
          destinationCountry,
        })
        const res = await fetch(`/api/corridor?${params.toString()}`)
        if (!res.ok) {
          throw new Error('Could not load corridor guidance')
        }
        const json = (await res.json()) as CorridorResponse
        if (!cancelled) setData(json)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load corridor guidance')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [originCountry, destinationCountry])

  return (
    <Card className="p-6">
      <CardHeader className="px-0 pt-0">
        <CardTitle>Relocation corridor guidance</CardTitle>
      </CardHeader>
      <CardContent className="px-0 space-y-4">
        <NotLegalAdvice />

        {!originCountry && (
          <p className="text-sm text-muted-foreground">
            Add a country code to the local lane to see relocation corridor guidance for moving to{' '}
            {destinationCountry}.
          </p>
        )}

        {originCountry && loading && <p className="text-sm text-muted-foreground">Loading corridor guidance…</p>}

        {originCountry && !loading && error && <p className="text-sm text-destructive">{error}</p>}

        {originCountry && !loading && !error && data && <CorridorResult data={data} />}
      </CardContent>
    </Card>
  )
}

function CorridorResult({ data }: { data: CorridorResponse }) {
  if (data.status === 'not-covered') {
    return (
      <div className="rounded-md border border-border p-4 text-sm">
        <p className="font-medium">Not covered</p>
        <p className="text-muted-foreground mt-1">
          We do not yet have verified relocation guidance for {data.originCountry} → {data.destinationCountry}. This
          means no source has been reviewed for this route yet — it is not an error.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {data.status === 'stale' && (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          This guidance was last reviewed on {data.lastReviewedAt} and may be out of date.
        </p>
      )}
      {data.routes.map((route) => (
        <div key={`${route.routeName}-${route.sourceUrl}`} className="rounded-md border border-border p-4 space-y-2">
          <p className="font-medium">{route.routeName}</p>
          <p className="text-sm text-muted-foreground">{route.summary}</p>
          <p className="text-sm">{route.requirementsText}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm pt-2 border-t border-border">
            <a
              href={route.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4 text-primary"
            >
              View source
            </a>
            <span className="text-muted-foreground">{formatSourcePublishedAt(route.sourcePublishedAt)}</span>
          </div>
        </div>
      ))}
    </div>
  )
}
