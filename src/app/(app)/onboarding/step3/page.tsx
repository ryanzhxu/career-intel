'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useIntakeForm } from '../use-intake-form';

export default function Step3Page() {
  const router = useRouter();
  const { answers, updateAnswers } = useIntakeForm();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const targetRoleFamily = (answers.targetRoleFamily as string) || '';
  const targetSeniority = (answers.targetSeniority as string) || '';

  const handleNext = () => {
    const newErrors: Record<string, string> = {};

    if (!targetRoleFamily) newErrors.targetRoleFamily = 'Please enter your target role';
    if (!targetSeniority) newErrors.targetSeniority = 'Please enter your target seniority level';

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    updateAnswers({
      targetRoleFamily,
      targetSeniority,
    });

    router.push('/onboarding/step4');
  };

  const handleBack = () => {
    router.push('/onboarding/step2');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold">Step 3 of 6</h2>
          <p className="text-sm text-muted-foreground">Target Role</p>
        </div>
        <div className="text-xs text-muted-foreground">50% complete</div>
      </div>

      <Card className="p-6 space-y-6">
        <div className="space-y-2">
          <Label htmlFor="role-family">Target Role Family</Label>
          <Input
            id="role-family"
            placeholder="e.g., Staff Engineer, Engineering Manager, Product Manager"
            value={targetRoleFamily}
            onChange={(e) => {
              updateAnswers({ targetRoleFamily: e.target.value });
              setErrors((prev) => {
                const { targetRoleFamily: _, ...rest } = prev;
                return rest;
              });
            }}
          />
          <p className="text-xs text-muted-foreground">
            Be specific about the type of role you're targeting.
          </p>
          {errors.targetRoleFamily && (
            <p className="text-sm text-destructive">{errors.targetRoleFamily}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="seniority">Target Seniority Level</Label>
          <Input
            id="seniority"
            placeholder="e.g., Senior, Staff, Lead, Principal"
            value={targetSeniority}
            onChange={(e) => {
              updateAnswers({ targetSeniority: e.target.value });
              setErrors((prev) => {
                const { targetSeniority: _, ...rest } = prev;
                return rest;
              });
            }}
          />
          <p className="text-xs text-muted-foreground">
            Describe the level of responsibility you're seeking.
          </p>
          {errors.targetSeniority && (
            <p className="text-sm text-destructive">{errors.targetSeniority}</p>
          )}
        </div>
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
