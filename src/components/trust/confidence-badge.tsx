'use client'

import * as React from 'react'
import { AlertCircle, CheckCircle, HelpCircle } from 'lucide-react'

import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import type { Confidence, ScoreBasis } from '@/lib/types'

interface ConfidenceBadgeProps {
  /** Confidence level: high, medium, or low. */
  level: Confidence
  /** How the confidence was determined: declared, parsed, inferred, or absent. */
  basis: ScoreBasis
  /** Optional additional CSS classes. */
  className?: string
}

function ConfidenceBadge({
  level,
  basis,
  className,
}: ConfidenceBadgeProps) {
  // WCAG 2.1 1.4.1: confidence must NEVER be encoded by color alone.
  // This component always renders a text label and an icon.

  // When basis is 'absent', we have no basis to be confident about anything.
  // Do NOT render a confidence level at all in this case.
  if (basis === 'absent') {
    return (
      <Badge
        variant="outline"
        className={cn('gap-1.5', className)}
      >
        <HelpCircle className="size-3" />
        <span>Not stated</span>
      </Badge>
    )
  }

  // Determine icon and colors based on confidence level
  const iconConfig = {
    high: {
      icon: CheckCircle,
      label: 'High confidence',
      colorClass: 'text-green-600 dark:text-green-400',
    },
    medium: {
      icon: AlertCircle,
      label: 'Medium confidence',
      colorClass: 'text-yellow-600 dark:text-yellow-400',
    },
    low: {
      icon: AlertCircle,
      label: 'Low confidence',
      // Use --confidence-opacity to de-emphasize low confidence values
      colorClass: 'opacity-confidence text-orange-600 dark:text-orange-400',
    },
  }

  const config = iconConfig[level]
  const Icon = config.icon

  return (
    <Badge
      variant="outline"
      className={cn('gap-1.5', className)}
    >
      <Icon className={cn('size-3', config.colorClass)} />
      <span>{config.label}</span>
    </Badge>
  )
}

export { ConfidenceBadge }
export type { ConfidenceBadgeProps }
