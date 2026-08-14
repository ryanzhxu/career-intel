'use client'

import * as React from 'react'
import { formatDistanceToNow } from 'date-fns'
import { Info } from 'lucide-react'

import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

// A claim with no evidence must not be renderable.
interface EvidenceChipProps {
  /** Unique identifier for the evidence item. This prop is required and cannot be omitted or defaulted. */
  evidenceItemId: string
  /** Display label for the evidence chip. */
  label: string
  /** The evidence text content to display in the popover. */
  evidenceText: string
  /** When the evidence was captured, for relative time display. */
  capturedAt: string | Date
  /** Optional additional CSS classes. */
  className?: string
}

function EvidenceChip({
  evidenceItemId,
  label,
  evidenceText,
  capturedAt,
  className,
}: EvidenceChipProps) {
  // Type narrowing: evidenceItemId must be a non-empty string
  // This ensures the component cannot be rendered without a valid ID
  if (!evidenceItemId || typeof evidenceItemId !== 'string') {
    throw new Error('EvidenceChip requires a non-empty evidenceItemId string')
  }

  const date = typeof capturedAt === 'string' ? new Date(capturedAt) : capturedAt
  const relativeTime = formatDistanceToNow(date, { addSuffix: true })
  const isoTime = date.toISOString()

  return (
    <Popover>
      <PopoverTrigger>
        <Badge
          variant="secondary"
          className={cn(
            'cursor-pointer hover:bg-accent transition-colors',
            className
          )}
        >
          <Info className="mr-1 size-3" />
          {label}
        </Badge>
      </PopoverTrigger>
      <PopoverContent className="w-80">
        <div className="space-y-2">
          <p className="text-sm font-medium">Evidence</p>
          <p className="text-sm text-muted-foreground">{evidenceText}</p>
          <p
            className="text-xs text-muted-foreground"
            title={isoTime}
          >
            Captured {relativeTime}
          </p>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export { EvidenceChip }
export type { EvidenceChipProps }
