'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { SavedSearchResponse } from '@/lib/contracts/search';

interface RunSearchButtonProps {
  search: SavedSearchResponse;
}

export function RunSearchButton({ search }: RunSearchButtonProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  const handleRun = async () => {
    setIsLoading(true);

    try {
      const response = await fetch('/api/search/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          savedSearchId: search.id,
          mode: search.mode,
          criteria: search.criteria,
        }),
      });

      const data = await response.json();

      // Handle 429 quota exceeded specifically
      if (response.status === 429 && data.status === 'quota_exceeded') {
        toast.error(
          'Results-per-refresh quota exceeded for your plan. Please upgrade to run more searches.'
        );
        return;
      }

      if (!response.ok) {
        throw new Error(data.error || 'Failed to run search');
      }

      // Success: navigate to opportunities page with the search run ID
      toast.success('Search started. Loading results...');
      router.push(`/opportunities?searchRunId=${data.searchRunId}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to run search'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Button
      variant="outline"
      onClick={handleRun}
      disabled={isLoading}
      size="sm"
    >
      {isLoading ? 'Running...' : 'Run'}
    </Button>
  );
}
