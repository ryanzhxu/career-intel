import { checkQuota } from '@/lib/usage';

interface UsageMeterProps {
  tenantId: string;
}

export async function UsageMeter({ tenantId }: UsageMeterProps) {
  try {
    const quota = await checkQuota(tenantId, 'saved_searches');

    // Handle unlimited case (when limit is Infinity)
    const displayText =
      quota.limit === Infinity
        ? `${quota.used} / Unlimited searches`
        : `${quota.used} of ${quota.limit} searches used`;

    return (
      <div className="text-xs text-muted-foreground">
        {displayText}
      </div>
    );
  } catch (error) {
    // Gracefully handle errors by showing a neutral message
    return (
      <div className="text-xs text-muted-foreground">
        Searches used
      </div>
    );
  }
}
