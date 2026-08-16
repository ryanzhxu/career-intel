'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, HelpCircle, Loader2, XCircle } from 'lucide-react';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { ConfidenceBadge, NotLegalAdvice } from '@/components/trust';
import { ListingResponseSchema, type ListingResponse } from '@/lib/contracts/listings';
import { AssessmentResponseSchema, type AssessmentResponse } from '@/lib/contracts/assessment';
import type { GateResult } from '@/lib/types';

interface OpportunityDetailClientProps {
  listingId: string;
  assessmentId: string | null;
}

// GateResult 'unknown' must always read as "needs review" — never softened
// toward pass, never hardened toward fail. See AGENTS.md safety boundaries.
export const GATE_RESULT_LABEL: Record<GateResult, string> = {
  pass: 'Pass',
  fail: 'Fail',
  unknown: 'Needs review',
};

const GATE_RESULT_ICON: Record<GateResult, typeof CheckCircle2> = {
  pass: CheckCircle2,
  fail: XCircle,
  unknown: HelpCircle,
};

// gateEvaluations.evidenceRefs is opaque — it has no evidence text or capture
// date, so it can only ever be rendered as a count, never through the trust
// component that shows evidence detail (that component requires real
// evidenceText/capturedAt and throws without them). This function only
// counts; it never invents content.
export function evidenceRefCount(evidenceRefs: unknown): number {
  if (Array.isArray(evidenceRefs)) return evidenceRefs.length;
  if (evidenceRefs && typeof evidenceRefs === 'object') return Object.keys(evidenceRefs).length;
  return 0;
}

export function OpportunityDetailClient({
  listingId,
  assessmentId,
}: OpportunityDetailClientProps) {
  // Fetch state is keyed by the id it was fetched for. "Loading"/"error" are
  // derived from comparing that key to the current id during render, rather
  // than reset with a separate setState call at the top of the effect — an
  // effect should only call setState from inside an async callback (the
  // .then/.catch below), never synchronously in its own body.
  const [listingResult, setListingResult] = useState<{
    key: string;
    data: ListingResponse | null;
    error: string | null;
  }>({ key: '', data: null, error: null });

  useEffect(() => {
    let cancelled = false;

    fetch(`/api/listings/${listingId}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) {
          throw new Error(body?.error ?? `Failed to load listing (${res.status})`);
        }
        return ListingResponseSchema.parse(body);
      })
      .then((parsed) => {
        if (!cancelled) setListingResult({ key: listingId, data: parsed, error: null });
      })
      .catch((err) => {
        if (!cancelled) {
          setListingResult({
            key: listingId,
            data: null,
            error: err instanceof Error ? err.message : 'Failed to load listing',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [listingId]);

  const listingLoading = listingResult.key !== listingId;
  const listing = listingResult.key === listingId ? listingResult.data : null;
  const listingError = listingResult.key === listingId ? listingResult.error : null;

  const [assessmentResult, setAssessmentResult] = useState<{
    key: string;
    data: AssessmentResponse | null;
    error: string | null;
  }>({ key: '', data: null, error: null });

  useEffect(() => {
    if (!assessmentId) {
      return;
    }

    let cancelled = false;

    fetch(`/api/assessment/${assessmentId}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) {
          throw new Error(body?.error ?? `Failed to load assessment (${res.status})`);
        }
        return AssessmentResponseSchema.parse(body);
      })
      .then((parsed) => {
        if (!cancelled) setAssessmentResult({ key: assessmentId, data: parsed, error: null });
      })
      .catch((err) => {
        if (!cancelled) {
          setAssessmentResult({
            key: assessmentId,
            data: null,
            error: err instanceof Error ? err.message : 'Failed to load assessment',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [assessmentId]);

  const assessmentLoading = assessmentId !== null && assessmentResult.key !== assessmentId;
  const assessment =
    assessmentId !== null && assessmentResult.key === assessmentId ? assessmentResult.data : null;
  const assessmentError =
    assessmentId !== null && assessmentResult.key === assessmentId ? assessmentResult.error : null;

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        {listingLoading && !listing && !listingError && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading listing…
          </p>
        )}

        {listingError && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertTitle>Could not load this listing</AlertTitle>
            <AlertDescription>{listingError}</AlertDescription>
          </Alert>
        )}

        {listing && (
          <Card>
            <CardHeader>
              <CardTitle>{listing.title}</CardTitle>
              <CardDescription>
                {listing.companyName}
                {listing.locationText ? ` · ${listing.locationText}` : ''}
                {listing.countryCode ? ` · ${listing.countryCode}` : ''}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {listing.descriptionText && (
                <p className="whitespace-pre-line text-muted-foreground">
                  {listing.descriptionText}
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                Last seen {new Date(listing.lastSeenAt).toLocaleDateString()}
                {listing.postedAt ? ` · Posted ${new Date(listing.postedAt).toLocaleDateString()}` : ''}
                {listing.closedAt ? ` · Closed ${new Date(listing.closedAt).toLocaleDateString()}` : ''}
              </p>
              {listing.applyUrl && (
                <a
                  href={listing.applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-sm text-primary underline"
                >
                  View original posting
                </a>
              )}
            </CardContent>
          </Card>
        )}

        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Assessment</h2>

          {assessmentId === null && (
            <Alert>
              <AlertCircle className="size-4" />
              <AlertTitle>No assessment available</AlertTitle>
              <AlertDescription>No assessment available for this listing.</AlertDescription>
            </Alert>
          )}

          {assessmentId !== null && assessmentLoading && !assessment && !assessmentError && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading assessment…
            </p>
          )}

          {assessmentError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertTitle>Could not load the assessment</AlertTitle>
              <AlertDescription>{assessmentError}</AlertDescription>
            </Alert>
          )}

          {assessment && (
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Factor scores</CardTitle>
                  <CardDescription>
                    Every scored dimension for this opportunity, with its confidence and
                    basis. A dimension with no usable data still gets a row.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {assessment.factorScores.map((score) => (
                    <div
                      key={score.dimension}
                      className="flex flex-wrap items-start justify-between gap-2 border-b pb-3 last:border-b-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{score.dimension}</p>
                        <p className="text-xs text-muted-foreground">
                          {score.explanation ?? 'No explanation provided.'}
                        </p>
                      </div>
                      <ConfidenceBadge level={score.confidence} basis={score.basis} />
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Eligibility gates</CardTitle>
                  <CardDescription>Overall status: {assessment.overallGateStatus}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {assessment.gateEvaluations.map((gate) => {
                    const count = evidenceRefCount(gate.evidenceRefs);
                    const Icon = GATE_RESULT_ICON[gate.result];
                    return (
                      <div
                        key={gate.gateRuleKey}
                        className="space-y-1 border-b pb-3 last:border-b-0 last:pb-0"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium">{gate.gateRuleKey}</p>
                          <Badge variant="outline" className="gap-1.5">
                            <Icon className="size-3" />
                            <span>{GATE_RESULT_LABEL[gate.result]}</span>
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{gate.reason}</p>
                        {count > 0 && (
                          <p className="text-xs text-muted-foreground">
                            Supported by {count} evidence item{count === 1 ? '' : 's'}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </>
          )}
        </section>

        <NotLegalAdvice />
      </div>
    </div>
  );
}
