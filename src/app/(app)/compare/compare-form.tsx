'use client'

/**
 * CompareForm — explicit local/relocation search inputs, POSTs to the real
 * POST /api/search/dual (src/app/api/search/dual/route.ts), then renders the
 * two lanes as two SEPARATE LanePanel instances plus delta badges plus
 * CorridorPanel. Inputs are deliberately NOT auto-derived from onboarding or
 * profile data — that's an intentional scope boundary for this task.
 *
 * Identity is resolved server-side via requireTenant() in page.tsx / the API
 * route — this component never sends a tenant/user id in the request body.
 */
import { useState, type FormEvent } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldLabel, FieldDescription, FieldGroup } from '@/components/ui/field'
import { Loader2 } from 'lucide-react'
import { LanePanel } from './lane-panel'
import { CorridorPanel } from './corridor-panel'
import { DeltaBadge, describeCompensationIncomparability } from './delta-badge'
import type { DualLaneSearchResult } from '@/lib/search/dual-lane'

interface LaneFormState {
  keywords: string
  location: string
  countryCode: string
}

const EMPTY_LANE: LaneFormState = { keywords: '', location: '', countryCode: '' }

/** Pure, exported so keyword parsing can be unit-tested directly against the real function. */
export function parseKeywords(raw: string): string[] {
  return raw
    .split(',')
    .map((keyword) => keyword.trim())
    .filter((keyword) => keyword.length > 0)
}

export function CompareForm() {
  const [local, setLocal] = useState<LaneFormState>(EMPTY_LANE)
  const [relocation, setRelocation] = useState<LaneFormState>(EMPTY_LANE)
  const [result, setResult] = useState<DualLaneSearchResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)

    const localKeywords = parseKeywords(local.keywords)
    const relocationKeywords = parseKeywords(relocation.keywords)

    // Client-side check before spending a network round trip — the server
    // (DualSearchRequestSchema) enforces the exact same rules for real.
    if (localKeywords.length === 0 || relocationKeywords.length === 0) {
      setError('Enter at least one keyword for both the local and relocation lanes.')
      return
    }
    if (!relocation.countryCode.trim()) {
      setError('A country code is required for the relocation lane.')
      return
    }

    setLoading(true)
    setResult(null)
    try {
      const response = await fetch('/api/search/dual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          local: {
            keywords: localKeywords,
            location: local.location.trim() || undefined,
            countryCode: local.countryCode.trim() || undefined,
          },
          relocation: {
            keywords: relocationKeywords,
            location: relocation.location.trim() || undefined,
            countryCode: relocation.countryCode.trim(),
          },
        }),
      })

      if (!response.ok) {
        const body = await response.json().catch(() => ({}) as { error?: string })
        throw new Error(body.error || 'Dual-lane search failed')
      }

      const data = (await response.json()) as DualLaneSearchResult
      setResult(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dual-lane search failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-8">
      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: 'var(--comparison-gap)' }}>
          <LaneInputs title="Local" idPrefix="local" value={local} onChange={setLocal} countryCodeRequired={false} />
          <LaneInputs
            title="Relocation"
            idPrefix="relocation"
            value={relocation}
            onChange={setRelocation}
            countryCodeRequired
          />
        </div>

        {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

        <Button type="submit" disabled={loading} className="mt-6 gap-2">
          {loading ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Comparing…
            </>
          ) : (
            'Compare'
          )}
        </Button>
      </form>

      {result && (
        <div className="space-y-8">
          <div>
            <h2 className="text-lg font-semibold mb-3">What changed, local vs relocation</h2>
            <div className="flex flex-wrap gap-3">
              <DeltaBadge kind="listings" value={result.deltas.listingsCountDelta} />
              <DeltaBadge kind="eligibleRate" value={result.deltas.eligibleRateDelta} />
              <DeltaBadge
                kind="compensation"
                value={result.deltas.compensation.medianAmountDelta}
                comparable={result.deltas.compensation.comparable}
                currency={result.deltas.compensation.currency}
                basis={result.deltas.compensation.basis}
                incomparableReason={describeCompensationIncomparability(
                  result.local.compensation,
                  result.relocation.compensation
                )}
              />
            </div>
          </div>

          {/*
            Two separate LanePanel instances, one per lane, laid out as
            distinct grid children with --comparison-gap between them — never
            a single combined array/list. See hard rule 2 in this task's brief.
          */}
          <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: 'var(--comparison-gap)' }}>
            <LanePanel title="Local" stats={result.local} />
            <LanePanel title="Relocation" stats={result.relocation} />
          </div>

          <CorridorPanel
            originCountry={local.countryCode.trim() || undefined}
            destinationCountry={relocation.countryCode.trim()}
          />
        </div>
      )}
    </div>
  )
}

function LaneInputs({
  title,
  idPrefix,
  value,
  onChange,
  countryCodeRequired,
}: {
  title: string
  idPrefix: string
  value: LaneFormState
  onChange: (next: LaneFormState) => void
  countryCodeRequired: boolean
}) {
  return (
    <Card className="p-6">
      <CardHeader className="px-0 pt-0">
        <CardTitle>{title} lane</CardTitle>
      </CardHeader>
      <CardContent className="px-0">
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor={`${idPrefix}-keywords`}>Keywords</FieldLabel>
            <Input
              id={`${idPrefix}-keywords`}
              placeholder="e.g. backend engineer, react"
              value={value.keywords}
              onChange={(event) => onChange({ ...value, keywords: event.target.value })}
              required
            />
            <FieldDescription>Comma-separated. At least one keyword is required.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor={`${idPrefix}-location`}>Location</FieldLabel>
            <Input
              id={`${idPrefix}-location`}
              placeholder="Optional, e.g. Singapore"
              value={value.location}
              onChange={(event) => onChange({ ...value, location: event.target.value })}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${idPrefix}-country`}>Country code</FieldLabel>
            <Input
              id={`${idPrefix}-country`}
              placeholder={countryCodeRequired ? 'e.g. SG' : 'Optional, e.g. HK'}
              value={value.countryCode}
              onChange={(event) => onChange({ ...value, countryCode: event.target.value })}
              required={countryCodeRequired}
            />
            <FieldDescription>
              {countryCodeRequired
                ? 'Required — used to run the relocation search and look up corridor guidance.'
                : 'Optional — used as the origin for relocation corridor guidance if supplied.'}
            </FieldDescription>
          </Field>
        </FieldGroup>
      </CardContent>
    </Card>
  )
}
