'use client';

import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { toast } from 'sonner';
import type { BillingCheckoutResponse, BillingPortalResponse } from '@/lib/contracts/billing';

export function BillingActions() {
  const [loading, setLoading] = useState(false);

  const handleUpgrade = async (planKey: 'focus' | 'relocate') => {
    setLoading(true);
    try {
      const response = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          planKey,
          term: 'month',
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        toast.error(error.error || 'Failed to start checkout');
        setLoading(false);
        return;
      }

      const data: BillingCheckoutResponse = await response.json();
      window.location.href = data.checkoutUrl;
    } catch (error) {
      toast.error('An error occurred. Please try again.');
      setLoading(false);
    }
  };

  const handleManageBilling = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/billing/portal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });

      if (!response.ok) {
        const error = await response.json();
        toast.error(error.error || 'Failed to open billing portal');
        setLoading(false);
        return;
      }

      const data: BillingPortalResponse = await response.json();
      window.location.href = data.portalUrl;
    } catch (error) {
      toast.error('An error occurred while opening the billing portal. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Button
          onClick={() => handleUpgrade('focus')}
          disabled={loading}
          className="w-full"
        >
          Upgrade to Focus
        </Button>
        <Button
          onClick={() => handleUpgrade('relocate')}
          disabled={loading}
          className="w-full"
        >
          Upgrade to Relocate
        </Button>
      </div>
      <Button
        onClick={handleManageBilling}
        disabled={loading}
        variant="outline"
        className="w-full"
      >
        Manage Billing
      </Button>
    </div>
  );
}
