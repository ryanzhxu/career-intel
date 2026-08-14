'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { useIntakeForm } from '../use-intake-form';

const COUNTRIES = [
  { code: 'US', name: 'United States' },
  { code: 'CA', name: 'Canada' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'SE', name: 'Sweden' },
  { code: 'AU', name: 'Australia' },
  { code: 'NZ', name: 'New Zealand' },
  { code: 'SG', name: 'Singapore' },
  { code: 'JP', name: 'Japan' },
  { code: 'IN', name: 'India' },
];

export default function Step2Page() {
  const router = useRouter();
  const { answers, updateAnswers } = useIntakeForm();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const goal = (answers.goal as string) || '';
  const originCountry = (answers.originCountry as string) || '';
  const targetCountries = (answers.targetCountries as string[]) || [];

  const handleGoalSelect = (newGoal: 'local_search' | 'open_to_relocation' | 'relocation_only') => {
    updateAnswers({ goal: newGoal });
    if (newGoal === 'local_search') {
      updateAnswers({ originCountry: undefined, targetCountries: undefined });
    }
    setErrors({});
  };

  const handleNext = () => {
    const newErrors: Record<string, string> = {};

    if (!goal) {
      newErrors.goal = 'Please select a goal';
    }

    if (goal !== 'local_search') {
      if (!originCountry) {
        newErrors.originCountry = 'Please select your origin country';
      }
      if (!targetCountries || targetCountries.length === 0) {
        newErrors.targetCountries = 'Please select at least one target country';
      }
      if (targetCountries.length > 3) {
        newErrors.targetCountries = 'Please select no more than 3 target countries';
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    router.push('/onboarding/step3');
  };

  const handleBack = () => {
    router.push('/onboarding');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold">Step 2 of 6</h2>
          <p className="text-sm text-muted-foreground">Career Goal</p>
        </div>
        <div className="text-xs text-muted-foreground">50% complete</div>
      </div>

      <Card className="p-6 space-y-6">
        <div className="space-y-4">
          <Label>What is your career goal?</Label>

          <div className="space-y-3">
            <label className="flex items-start p-4 border border-input rounded-lg cursor-pointer hover:bg-accent transition-colors">
              <input
                type="radio"
                name="goal"
                value="local_search"
                checked={goal === 'local_search'}
                onChange={() => handleGoalSelect('local_search')}
                className="mt-1"
              />
              <div className="ml-3">
                <div className="font-medium">Local Search</div>
                <p className="text-sm text-muted-foreground">
                  I want to stay in my current country and search locally.
                </p>
              </div>
            </label>

            <label className="flex items-start p-4 border border-input rounded-lg cursor-pointer hover:bg-accent transition-colors">
              <input
                type="radio"
                name="goal"
                value="open_to_relocation"
                checked={goal === 'open_to_relocation'}
                onChange={() => handleGoalSelect('open_to_relocation')}
                className="mt-1"
              />
              <div className="ml-3">
                <div className="font-medium">Open to Relocation</div>
                <p className="text-sm text-muted-foreground">
                  I prefer to stay local, but I'm open to opportunities abroad.
                </p>
              </div>
            </label>

            <label className="flex items-start p-4 border border-input rounded-lg cursor-pointer hover:bg-accent transition-colors">
              <input
                type="radio"
                name="goal"
                value="relocation_only"
                checked={goal === 'relocation_only'}
                onChange={() => handleGoalSelect('relocation_only')}
                className="mt-1"
              />
              <div className="ml-3">
                <div className="font-medium">Relocation Only</div>
                <p className="text-sm text-muted-foreground">
                  I'm only looking for opportunities abroad.
                </p>
              </div>
            </label>
          </div>

          {errors.goal && <p className="text-sm text-destructive">{errors.goal}</p>}
        </div>

        {goal !== 'local_search' && (
          <div className="border-t pt-6 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="origin">Origin Country</Label>
              <select
                id="origin"
                value={originCountry}
                onChange={(e) => {
                  updateAnswers({ originCountry: e.target.value });
                  setErrors((prev) => {
                    const { originCountry: _, ...rest } = prev;
                    return rest;
                  });
                }}
                className="w-full px-3 py-2 border border-input rounded-md bg-background text-foreground"
              >
                <option value="">Select your origin country</option>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
              {errors.originCountry && (
                <p className="text-sm text-destructive">{errors.originCountry}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Target Countries (select up to 3)</Label>
              <div className="grid grid-cols-2 gap-3 max-h-64 overflow-y-auto p-2 border border-input rounded-md">
                {COUNTRIES.map((c) => (
                  <label key={c.code} className="flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={targetCountries.includes(c.code)}
                      onChange={(e) => {
                        if (e.target.checked && targetCountries.length < 3) {
                          updateAnswers({ targetCountries: [...targetCountries, c.code] });
                        } else if (!e.target.checked) {
                          updateAnswers({
                            targetCountries: targetCountries.filter((code) => code !== c.code),
                          });
                        }
                        setErrors((prev) => {
                          const { targetCountries: _, ...rest } = prev;
                          return rest;
                        });
                      }}
                      disabled={
                        !targetCountries.includes(c.code) && targetCountries.length >= 3
                      }
                      className="mr-2"
                    />
                    <span className="text-sm">{c.name}</span>
                  </label>
                ))}
              </div>
              {errors.targetCountries && (
                <p className="text-sm text-destructive">{errors.targetCountries}</p>
              )}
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
