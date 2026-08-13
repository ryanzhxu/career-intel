'use client'

import * as React from 'react'
import { AlertCircle } from 'lucide-react'

import { cn } from '@/lib/utils'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'

interface NotLegalAdviceProps {
  /** Optional additional CSS classes. */
  className?: string
}

/**
 * Non-dismissible legal notice for immigration, tax, and compensation surfaces.
 *
 * This notice is fixed to the page and cannot be closed. It makes clear that
 * information presented is informational only, not legal advice, and sourced
 * content with dates is shown. Use this on surfaces that involve sensitive
 * legal, tax, or employment-related information.
 *
 * No close button. No collapse. Always visible.
 */
function NotLegalAdvice({ className }: NotLegalAdviceProps) {
  return (
    <Alert variant="default" className={cn('border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950', className)}>
      <AlertCircle className="size-4 text-amber-600 dark:text-amber-400" />
      <AlertTitle className="text-amber-900 dark:text-amber-50">
        Informational Only
      </AlertTitle>
      <AlertDescription className="text-amber-800 dark:text-amber-100">
        This content is for informational purposes only and is not legal, tax,
        or employment advice. All sourced information includes dates of capture;
        verify current regulations and consult qualified professionals before
        making decisions based on this information.
      </AlertDescription>
    </Alert>
  )
}

export { NotLegalAdvice }
export type { NotLegalAdviceProps }
