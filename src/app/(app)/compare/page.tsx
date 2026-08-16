/**
 * /compare — local vs relocation side-by-side comparison (T-47).
 *
 * Server shell, matching the pattern in src/app/(app)/settings/privacy/page.tsx:
 * identity resolves via requireTenant() (never the request body — hard rule 1),
 * entitlement is checked server-side, and a tenant without dualLaneSearch sees
 * an upsell instead of a broken or silently-disabled form (hard rule 5).
 */
import Link from 'next/link'
import { requireTenant } from '@/lib/tenant'
import { getEntitlements } from '@/lib/entitlements'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { CompareForm } from './compare-form'

export default async function ComparePage() {
  const { tenantId } = await requireTenant()

  // This page only reads dualLaneSearch, so on failure to load entitlements
  // (e.g. the tenant's Plan row is missing) we only need an honest value for
  // that one field — falling through to the existing upsell branch below,
  // rather than crashing the page.
  let dualLaneSearch: boolean;
  try {
    dualLaneSearch = (await getEntitlements(tenantId)).dualLaneSearch;
  } catch {
    dualLaneSearch = false;
  }

  if (!dualLaneSearch) {
    return (
      <div className="min-h-screen bg-background">
        <div className="max-w-3xl mx-auto px-4 py-8">
          <header className="mb-8">
            <h1 className="text-3xl font-bold tracking-tight">Compare: local vs relocation</h1>
          </header>
          <Card className="p-6">
            <CardHeader className="px-0 pt-0">
              <CardTitle>Dual-lane comparison is a paid feature</CardTitle>
            </CardHeader>
            <CardContent className="px-0 space-y-4">
              <p className="text-sm text-muted-foreground">
                Comparing a local search against a relocation search side by side — including
                relocation corridor guidance for the destination — requires a plan with dual-lane
                search. Upgrade your plan to unlock this comparison.
              </p>
              <Link href="/settings">
                <Button>View plans</Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-5xl mx-auto px-4 py-8">
        <header className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">Compare: local vs relocation</h1>
          <p className="text-muted-foreground mt-2">
            Run a local search and a relocation search side by side, and see relocation corridor
            guidance for the destination.
          </p>
        </header>
        <CompareForm />
      </div>
    </div>
  )
}
