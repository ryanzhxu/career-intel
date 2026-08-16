import { requireTenant } from '@/lib/tenant';
import { getEntitlements } from '@/lib/entitlements';
import { db } from '@/lib/db';
import { Card } from '@/components/ui/card';
import { BillingActions } from './billing-actions';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default async function SettingsPage() {
  const { tenantId } = await requireTenant();

  // Fetch the current plan, with graceful fallback to "Scan" on any error
  let planName = 'Scan';
  try {
    const entitlements = await getEntitlements(tenantId);
    const plan = await db.plan.findUnique({
      where: { key: entitlements.planKey },
    });
    if (plan?.displayName) {
      planName = plan.displayName;
    }
  } catch (error) {
    // Gracefully fall back to free tier on any error
    planName = 'Scan';
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <header className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
          <p className="text-muted-foreground mt-2">
            Manage your account, billing, and preferences.
          </p>
        </header>

        {/* Current Plan Section */}
        <Card className="mb-8 p-6">
          <h2 className="text-xl font-semibold mb-4">Current Plan</h2>
          <div className="mb-6">
            <p className="text-sm text-muted-foreground mb-2">Active Plan</p>
            <p className="text-2xl font-bold">{planName}</p>
          </div>
          <BillingActions />
        </Card>

        {/* Privacy & Data Link */}
        <Card className="p-6">
          <h2 className="text-xl font-semibold mb-4">Privacy & Data</h2>
          <p className="text-sm text-muted-foreground mb-4">
            Manage your data, consent preferences, and account deletion.
          </p>
          <Link href="/settings/privacy">
            <Button variant="outline">View Privacy Settings</Button>
          </Link>
        </Card>
      </div>
    </div>
  );
}
