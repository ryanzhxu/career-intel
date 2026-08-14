'use client'

import * as React from 'react'
import { formatDistanceToNow } from 'date-fns'

import { cn } from '@/lib/utils'

interface Source {
  name: string
  url?: string
  lastSeenAt: string | Date
}

interface ProvenanceFooterProps {
  /** Array of sources where this information was found. */
  sources: Source[]
  /** Optional additional CSS classes. */
  className?: string
}

function ProvenanceFooter({ sources, className }: ProvenanceFooterProps) {
  // If sources is empty, render explicit text rather than nothing
  // Silence reads as "no problem" — we must be explicit about missing sources
  if (!sources || sources.length === 0) {
    return (
      <p className={cn('text-xs text-muted-foreground', className)}>
        No source recorded
      </p>
    )
  }

  return (
    <div className={cn('flex flex-wrap gap-4', className)}>
      {sources.map((source, index) => {
        const date =
          typeof source.lastSeenAt === 'string'
            ? new Date(source.lastSeenAt)
            : source.lastSeenAt
        const relativeTime = formatDistanceToNow(date, { addSuffix: true })
        const isoTime = date.toISOString()

        const sourceName = source.url ? (
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-medium text-foreground hover:underline"
          >
            {source.name}
          </a>
        ) : (
          <span className="text-xs font-medium text-foreground">
            {source.name}
          </span>
        )

        return (
          <div
            key={index}
            className="text-xs text-muted-foreground"
            title={isoTime}
          >
            Seen on {sourceName} · {relativeTime}
          </div>
        )
      })}
    </div>
  )
}

export { ProvenanceFooter }
export type { ProvenanceFooterProps, Source }
