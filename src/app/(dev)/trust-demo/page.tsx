import * as React from 'react'
import { Separator } from '@/components/ui/separator'
import {
  EvidenceChip,
  ProvenanceFooter,
  ConfidenceBadge,
  NotLegalAdvice,
} from '@/components/trust'

export default function TrustDemoPage() {
  const now = new Date()
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)
  const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000)

  return (
    <div className="space-y-12 p-8 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold mb-2">Trust Component Demo</h1>
        <p className="text-muted-foreground">
          All components rendering in every state for verification.
        </p>
      </div>

      <Separator />

      {/* ============================================================
          1. EVIDENCE CHIP COMPONENT
          ============================================================ */}
      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-semibold">1. EvidenceChip</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Small inline chip. Click to open popover showing evidence text and
            date. Props require evidenceItemId (string) — it cannot be rendered
            without one.
          </p>
        </div>

        <div className="space-y-4 p-4 bg-card border rounded-lg">
          <div>
            <p className="text-sm font-medium mb-2">With evidence data:</p>
            <div className="flex flex-wrap gap-2">
              <EvidenceChip
                evidenceItemId="emp-001"
                label="LinkedIn Profile"
                evidenceText="Senior Software Engineer at Acme Corp, 2020–2023. Responsibilities included leading backend architecture and mentoring junior engineers."
                capturedAt={oneHourAgo}
              />
              <EvidenceChip
                evidenceItemId="cred-002"
                label="AWS Certification"
                evidenceText="AWS Certified Solutions Architect – Professional, valid through 2025."
                capturedAt={threeDaysAgo}
              />
              <EvidenceChip
                evidenceItemId="edu-003"
                label="GitHub Contributions"
                evidenceText="1,247 contributions to public repositories in the past year. Primary languages: TypeScript, Python, Go."
                capturedAt={now}
              />
            </div>
          </div>
        </div>
      </section>

      <Separator />

      {/* ============================================================
          2. PROVENANCE FOOTER COMPONENT
          ============================================================ */}
      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-semibold">2. ProvenanceFooter</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Renders "Seen on {'{source}'} · {'{relative time}'}" per source. Shows absolute
            ISO timestamp in tooltip. Empty sources render "No source recorded".
          </p>
        </div>

        <div className="space-y-4 p-4 bg-card border rounded-lg">
          <div>
            <p className="text-sm font-medium mb-3">With multiple sources:</p>
            <ProvenanceFooter
              sources={[
                {
                  name: 'LinkedIn Jobs',
                  url: 'https://linkedin.com/jobs',
                  lastSeenAt: oneHourAgo,
                },
                {
                  name: 'Glassdoor',
                  url: 'https://glassdoor.com',
                  lastSeenAt: threeDaysAgo,
                },
                {
                  name: 'Company Website',
                  url: 'https://company.com/careers',
                  lastSeenAt: now,
                },
              ]}
            />
          </div>

          <div>
            <p className="text-sm font-medium mb-3">With single source (no URL):</p>
            <ProvenanceFooter
              sources={[
                {
                  name: 'Internal Database',
                  lastSeenAt: now,
                },
              ]}
            />
          </div>

          <div>
            <p className="text-sm font-medium mb-3">Empty sources (shows explicit text):</p>
            <ProvenanceFooter sources={[]} />
          </div>
        </div>
      </section>

      <Separator />

      {/* ============================================================
          3. CONFIDENCE BADGE COMPONENT
          ============================================================ */}
      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-semibold">3. ConfidenceBadge</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Renders confidence level with text label and icon (WCAG 2.1 1.4.1).
            Uses --confidence-opacity for de-emphasis. When basis='absent', shows
            "Not stated" without a confidence level.
          </p>
        </div>

        <div className="space-y-6 p-4 bg-card border rounded-lg">
          {/* High Confidence */}
          <div>
            <p className="text-sm font-medium mb-2">High confidence (all basis values):</p>
            <div className="flex flex-wrap gap-2">
              <ConfidenceBadge level="high" basis="declared" />
              <ConfidenceBadge level="high" basis="parsed" />
              <ConfidenceBadge level="high" basis="inferred" />
            </div>
          </div>

          {/* Medium Confidence */}
          <div>
            <p className="text-sm font-medium mb-2">Medium confidence (all basis values):</p>
            <div className="flex flex-wrap gap-2">
              <ConfidenceBadge level="medium" basis="declared" />
              <ConfidenceBadge level="medium" basis="parsed" />
              <ConfidenceBadge level="medium" basis="inferred" />
            </div>
          </div>

          {/* Low Confidence (with opacity) */}
          <div>
            <p className="text-sm font-medium mb-2">
              Low confidence (all basis values, using --confidence-opacity):
            </p>
            <div className="flex flex-wrap gap-2">
              <ConfidenceBadge level="low" basis="declared" />
              <ConfidenceBadge level="low" basis="parsed" />
              <ConfidenceBadge level="low" basis="inferred" />
            </div>
          </div>

          {/* Basis = 'absent' (no confidence level shown at all) */}
          <div>
            <p className="text-sm font-medium mb-2">
              basis='absent' (shows only "Not stated", no confidence level):
            </p>
            <div className="flex flex-wrap gap-2">
              <ConfidenceBadge level="high" basis="absent" />
              <ConfidenceBadge level="medium" basis="absent" />
              <ConfidenceBadge level="low" basis="absent" />
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Note: All three show "Not stated" because basis='absent' means we have no
              basis for any confidence level. The level prop is ignored when basis='absent'.
            </p>
          </div>
        </div>
      </section>

      <Separator />

      {/* ============================================================
          4. NOT LEGAL ADVICE COMPONENT
          ============================================================ */}
      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-semibold">4. NotLegalAdvice</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Fixed, NON-dismissible notice. No close button, no collapse. Use on
            immigration/tax/compensation surfaces.
          </p>
        </div>

        <div className="p-4 bg-card border rounded-lg">
          <NotLegalAdvice />
        </div>
      </section>

      <Separator />

      <div className="text-sm text-muted-foreground">
        <p>
          All components are fully typed and render correctly. EvidenceChip cannot
          be rendered without evidenceItemId. ConfidenceBadge always renders text
          labels (never color-only). ProvenanceFooter renders "No source recorded"
          on empty input. NotLegalAdvice has no dismiss mechanism.
        </p>
      </div>
    </div>
  )
}
