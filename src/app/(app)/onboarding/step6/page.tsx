'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useIntakeForm } from '../use-intake-form';
import { deriveDeclarations, summarizeInferences } from '@/lib/intake';
import { EvidenceChip } from '@/components/trust/evidence-chip';

export default function Step6Page() {
  const router = useRouter();
  const { answers } = useIntakeForm();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string>('');

  const declarations = deriveDeclarations(answers as any);
  const inferences = summarizeInferences(answers as any);

  const handleConfirm = async () => {
    setIsSubmitting(true);
    setError('');

    try {
      const response = await fetch('/api/profile/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          evidenceItems: answers.evidenceItems || [],
          eligibilityDeclarations: declarations.map((d) => ({
            type: d.type,
            value: d.value,
            evidenceItemId: d.evidenceItemId,
          })),
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to save profile');
      }

      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      setIsSubmitting(false);
    }
  };

  const handleBack = () => {
    router.push('/onboarding/step5');
  };

  const handleEdit = (step: number) => {
    router.push(`/onboarding/step${step}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold">Step 6 of 6</h2>
          <p className="text-sm text-muted-foreground">Review and Confirm</p>
        </div>
        <div className="text-xs text-muted-foreground">100% complete</div>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 text-destructive rounded-lg text-sm">{error}</div>
      )}

      <div className="space-y-4">
        {/* Step 1 Review */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Current Situation</h3>
            <Button
              onClick={() => handleEdit(1)}
              variant="ghost"
              size="sm"
              className="text-xs"
            >
              Edit
            </Button>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Country:</span>
              <span>{answers.currentCountry}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Current Role:</span>
              <span>{answers.currentRole}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Years of Experience:</span>
              <span>{answers.yearsExperience}</span>
            </div>
          </div>
        </Card>

        {/* Step 2 Review */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Career Goal</h3>
            <Button
              onClick={() => handleEdit(2)}
              variant="ghost"
              size="sm"
              className="text-xs"
            >
              Edit
            </Button>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Goal:</span>
              <span className="capitalize">
                {String(answers.goal).replace(/_/g, ' ')}
              </span>
            </div>
            {answers.goal !== 'local_search' && (
              <>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Origin Country:</span>
                  <span>{answers.originCountry}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Target Countries:</span>
                  <span>{answers.targetCountries?.join(', ')}</span>
                </div>
              </>
            )}
          </div>
        </Card>

        {/* Step 3 Review */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Target Role</h3>
            <Button
              onClick={() => handleEdit(3)}
              variant="ghost"
              size="sm"
              className="text-xs"
            >
              Edit
            </Button>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Target Role:</span>
              <span>{answers.targetRoleFamily}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Target Seniority:</span>
              <span>{answers.targetSeniority}</span>
            </div>
          </div>
        </Card>

        {/* Step 4 Review */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Hard Constraints</h3>
            <Button
              onClick={() => handleEdit(4)}
              variant="ghost"
              size="sm"
              className="text-xs"
            >
              Edit
            </Button>
          </div>
          <div className="space-y-2 text-sm">
            {answers.languages && answers.languages.length > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Languages:</span>
                <span>{answers.languages.join(', ')}</span>
              </div>
            )}
            {answers.salaryFloor && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Salary Floor:</span>
                <span>
                  {answers.salaryFloor} {answers.salaryCurrency || 'USD'}
                </span>
              </div>
            )}
            {answers.employmentTypes && answers.employmentTypes.length > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Employment Types:</span>
                <span>{answers.employmentTypes.join(', ')}</span>
              </div>
            )}
            {(!answers.languages || answers.languages.length === 0) &&
              !answers.salaryFloor &&
              (!answers.employmentTypes || answers.employmentTypes.length === 0) && (
                <p className="text-muted-foreground italic">No constraints specified</p>
              )}
          </div>
        </Card>

        {/* Step 5 Review */}
        {answers.evidenceItems && answers.evidenceItems.length > 0 && (
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Evidence ({answers.evidenceItems.length} items)</h3>
              <Button
                onClick={() => handleEdit(5)}
                variant="ghost"
                size="sm"
                className="text-xs"
              >
                Edit
              </Button>
            </div>
            <div className="space-y-2 text-sm max-h-48 overflow-y-auto">
              {answers.evidenceItems.map((item, idx) => (
                <div key={idx} className="p-2 bg-secondary/20 rounded text-xs space-y-1">
                  <div className="font-medium capitalize">{item.kind}</div>
                  <div>{item.text}</div>
                  {(item.startDate || item.endDate) && (
                    <div className="text-muted-foreground">
                      {item.startDate && new Date(item.startDate).toLocaleDateString()}
                      {item.startDate && item.endDate && ' - '}
                      {item.endDate && new Date(item.endDate).toLocaleDateString()}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Declarations Summary */}
        {declarations.length > 0 && (
          <Card className="p-4 space-y-3 border-blue-200">
            <h3 className="font-semibold text-blue-900">Eligibility Declarations</h3>
            <p className="text-xs text-muted-foreground">
              These declarations will be stored and used to match you with appropriate opportunities.
            </p>
            <div className="space-y-2">
              {declarations.map((decl, idx) => (
                <div key={idx} className="text-sm p-2 bg-blue-50 rounded">
                  <div className="font-medium capitalize">{decl.type}</div>
                  <div className="text-gray-700">{decl.value}</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Source: {decl.derivedFrom}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Inferences Summary (should be empty) */}
        {inferences.length > 0 && (
          <Card className="p-4 space-y-3 border-amber-200">
            <h3 className="font-semibold text-amber-900">System Inferences</h3>
            <p className="text-xs text-muted-foreground">
              These are things the system concluded from your answers. You can edit them.
            </p>
            <div className="space-y-2">
              {inferences.map((inf, idx) => (
                <div key={idx} className="text-sm p-2 bg-amber-50 rounded space-y-1">
                  <div className="font-medium capitalize">{inf.field}</div>
                  <div className="text-gray-700">{inf.inferredValue}</div>
                  <div className="text-xs text-muted-foreground">Basis: {inf.basis}</div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Consent Notice */}
        <Card className="p-4 space-y-2 bg-muted/50 border-0">
          <p className="text-sm">
            By clicking Confirm, you agree to store this profile and eligibility declarations.
            These will be used to match you with career opportunities that fit your goals and
            constraints.
          </p>
          <p className="text-xs text-muted-foreground">
            You can edit or delete your profile at any time.
          </p>
        </Card>
      </div>

      <div className="flex justify-between gap-3">
        <Button onClick={handleBack} variant="outline" size="lg" disabled={isSubmitting}>
          Back
        </Button>
        <Button onClick={handleConfirm} size="lg" disabled={isSubmitting}>
          {isSubmitting ? 'Confirming...' : 'Confirm'}
        </Button>
      </div>
    </div>
  );
}
