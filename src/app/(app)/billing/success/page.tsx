import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

export default async function BillingSuccessPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <Card className="p-6 bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-900">
          <h1 className="text-2xl font-bold mb-4">Subscription Updated</h1>
          <p className="text-muted-foreground mb-6">
            Checkout complete. Your plan will update as soon as Stripe confirms the payment — this usually takes a few seconds.
          </p>
          <Link href="/settings">
            <Button>Back to Settings</Button>
          </Link>
        </Card>
      </div>
    </div>
  );
}
