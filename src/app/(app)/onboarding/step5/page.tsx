'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useIntakeForm } from '../use-intake-form';
import type { EvidenceKind } from '@/lib/types';

const EVIDENCE_KINDS = ['employment', 'education', 'credential', 'achievement', 'skill'] as const;

interface EvidenceInput {
  kind: EvidenceKind;
  text: string;
  startDate?: string;
  endDate?: string;
}

export default function Step5Page() {
  const router = useRouter();
  const { answers, updateAnswers } = useIntakeForm();

  const evidenceItems = (answers.evidenceItems as EvidenceInput[]) || [];
  const [formState, setFormState] = useState<EvidenceInput>({
    kind: 'employment',
    text: '',
  });

  const handleAddEvidence = () => {
    if (formState.text.trim()) {
      updateAnswers({
        evidenceItems: [...evidenceItems, formState],
      });
      setFormState({ kind: 'employment', text: '' });
    }
  };

  const handleRemoveEvidence = (index: number) => {
    updateAnswers({
      evidenceItems: evidenceItems.filter((_, i) => i !== index),
    });
  };

  const handleNext = () => {
    router.push('/onboarding/step6');
  };

  const handleBack = () => {
    router.push('/onboarding/step4');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold">Step 5 of 6</h2>
          <p className="text-sm text-muted-foreground">Evidence</p>
        </div>
        <div className="text-xs text-muted-foreground">90% complete</div>
      </div>

      <Card className="p-6 space-y-6">
        <div className="space-y-2">
          <Label>Add Evidence Items (Optional)</Label>
          <p className="text-sm text-muted-foreground">
            Share your employment history, education, credentials, achievements, and skills.
            These help us understand your background better.
          </p>
        </div>

        <div className="border-t pt-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="kind">Type</Label>
            <select
              id="kind"
              value={formState.kind}
              onChange={(e) => setFormState({ ...formState, kind: e.target.value as EvidenceKind })}
              className="w-full px-3 py-2 border border-input rounded-md bg-background text-foreground"
            >
              {EVIDENCE_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {kind.charAt(0).toUpperCase() + kind.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="text">Description</Label>
            <textarea
              id="text"
              placeholder="e.g., Senior Software Engineer at Acme Corp, led team of 5 engineers"
              value={formState.text}
              onChange={(e) => setFormState({ ...formState, text: e.target.value })}
              className="w-full px-3 py-2 border border-input rounded-md bg-background text-foreground min-h-24"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="start">Start Date (Optional)</Label>
              <Input
                id="start"
                type="date"
                value={formState.startDate || ''}
                onChange={(e) => setFormState({ ...formState, startDate: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="end">End Date (Optional)</Label>
              <Input
                id="end"
                type="date"
                value={formState.endDate || ''}
                onChange={(e) => setFormState({ ...formState, endDate: e.target.value })}
              />
            </div>
          </div>

          <Button onClick={handleAddEvidence} className="w-full" variant="outline">
            Add Evidence Item
          </Button>
        </div>

        {evidenceItems.length > 0 && (
          <div className="border-t pt-4 space-y-3">
            <h3 className="font-semibold">Your Evidence Items ({evidenceItems.length})</h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {evidenceItems.map((item, idx) => (
                <div key={idx} className="p-3 border border-input rounded-lg space-y-2">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="text-xs font-medium text-muted-foreground uppercase">
                        {item.kind}
                      </div>
                      <p className="text-sm mt-1">{item.text}</p>
                      {(item.startDate || item.endDate) && (
                        <p className="text-xs text-muted-foreground mt-2">
                          {item.startDate && new Date(item.startDate).toLocaleDateString()}
                          {item.startDate && item.endDate && ' - '}
                          {item.endDate && new Date(item.endDate).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => handleRemoveEvidence(idx)}
                      className="text-xs text-destructive hover:font-bold ml-2"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <div className="flex justify-between gap-3">
        <Button onClick={handleBack} variant="outline" size="lg">
          Back
        </Button>
        <Button onClick={handleNext} size="lg">
          Next
        </Button>
      </div>
    </div>
  );
}
