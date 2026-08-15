'use client';

import { useState } from 'react';
import { Switch } from '@/components/ui/switch';
import { CONSENT_SCOPES } from '@/lib/types';
import type { ConsentScope } from '@/lib/types';

interface ConsentToggleListProps {
  consentData: Record<string, { granted: boolean; grantedAt?: Date; revokedAt?: Date | null }>;
}

// Plain-language descriptions for each consent scope
const SCOPE_DESCRIPTIONS: Record<ConsentScope, { label: string; description: string }> = {
  store_profile: {
    label: 'Store your profile and evidence',
    description: 'Allow us to save your profile information, work history, education, and credentials for future searches.',
  },
  run_searches: {
    label: 'Run job searches',
    description: 'Allow us to execute searches across job boards and sources to find matching opportunities.',
  },
  store_tracker: {
    label: 'Track job opportunities',
    description: 'Allow us to save and track opportunities you are interested in, including assessments and evaluations.',
  },
  generate_documents: {
    label: 'Generate documents',
    description: 'Allow us to create personalized documents like cover letters and resumes based on your profile and job matches.',
  },
  email_updates: {
    label: 'Send email updates',
    description: 'Allow us to send you email notifications about new opportunities, saved searches, and important account updates.',
  },
};

function formatDate(date: Date | undefined): string {
  if (!date) return '';
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ConsentToggleList({ consentData }: ConsentToggleListProps) {
  const [state, setState] = useState<Record<string, boolean>>(
    Object.entries(consentData).reduce(
      (acc, [scope, data]) => ({
        ...acc,
        [scope]: data.granted,
      }),
      {}
    )
  );
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleToggle = async (scope: ConsentScope) => {
    setLoading(scope);
    setError(null);

    try {
      const isCurrentlyGranted = state[scope];
      const response = await fetch('/api/privacy/consent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          scope,
          grant: !isCurrentlyGranted,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to update consent');
      }

      setState((prev) => ({
        ...prev,
        [scope]: !isCurrentlyGranted,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      setLoading(null);
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="space-y-6">
      {CONSENT_SCOPES.map((scope) => {
        const desc = SCOPE_DESCRIPTIONS[scope];
        const isGranted = state[scope] || false;
        const isLoading = loading === scope;
        const scopeData = consentData[scope];

        return (
          <div key={scope} className="flex items-start justify-between py-4 border-b last:border-b-0">
            <div className="flex-1 pr-4">
              <div className="flex items-center gap-2">
                <h3 className="font-medium text-sm">{desc.label}</h3>
              </div>
              <p className="text-xs text-muted-foreground mt-1">{desc.description}</p>
              {scopeData.grantedAt && (
                <p className="text-xs text-muted-foreground mt-2">
                  {isGranted
                    ? `Granted on ${formatDate(scopeData.grantedAt)}`
                    : `Last granted on ${formatDate(scopeData.grantedAt)}`}
                  {scopeData.revokedAt && `, revoked on ${formatDate(scopeData.revokedAt)}`}
                </p>
              )}
            </div>
            <Switch
              checked={isGranted}
              onCheckedChange={() => handleToggle(scope)}
              disabled={isLoading}
              aria-label={`Toggle ${desc.label}`}
            />
          </div>
        );
      })}
      {error && (
        <div className="mt-4 p-3 bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-900 rounded text-sm text-red-800 dark:text-red-100">
          {error}
        </div>
      )}
    </div>
  );
}
