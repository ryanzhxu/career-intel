'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useIntakeForm } from './use-intake-form';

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

export default function Step1Page() {
  const router = useRouter();
  const { answers, updateAnswers } = useIntakeForm();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const currentCountry = (answers.currentCountry as string) || '';
  const currentRole = (answers.currentRole as string) || '';
  const yearsExperience =
    answers.yearsExperience !== undefined ? String(answers.yearsExperience) : '';

  const handleNext = () => {
    const newErrors: Record<string, string> = {};

    if (!currentCountry) newErrors.currentCountry = 'Please select your current country';
    if (!currentRole) newErrors.currentRole = 'Please enter your current role';
    if (!yearsExperience) newErrors.yearsExperience = 'Please enter your years of experience';
    if (yearsExperience && isNaN(Number(yearsExperience))) {
      newErrors.yearsExperience = 'Please enter a valid number';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    updateAnswers({
      currentCountry,
      currentRole,
      yearsExperience: Number(yearsExperience),
    });

    router.push('/onboarding/step2');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold">Step 1 of 6</h2>
          <p className="text-sm text-muted-foreground">Current Situation</p>
        </div>
        <div className="text-xs text-muted-foreground">25% complete</div>
      </div>

      <Card className="p-6 space-y-6">
        <div className="space-y-2">
          <Label htmlFor="country">Current Country</Label>
          <select
            id="country"
            value={currentCountry}
            onChange={(e) => {
              updateAnswers({ currentCountry: e.target.value });
              setErrors((prev) => {
                const { currentCountry: _, ...rest } = prev;
                return rest;
              });
            }}
            className="w-full px-3 py-2 border border-input rounded-md bg-background text-foreground"
          >
            <option value="">Select a country</option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
          {errors.currentCountry && (
            <p className="text-sm text-destructive">{errors.currentCountry}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="role">Current Role</Label>
          <Input
            id="role"
            placeholder="e.g., Senior Software Engineer, Product Manager"
            value={currentRole}
            onChange={(e) => {
              updateAnswers({ currentRole: e.target.value });
              setErrors((prev) => {
                const { currentRole: _, ...rest } = prev;
                return rest;
              });
            }}
          />
          {errors.currentRole && (
            <p className="text-sm text-destructive">{errors.currentRole}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="experience">Years of Experience</Label>
          <Input
            id="experience"
            type="number"
            min="0"
            placeholder="e.g., 5"
            value={yearsExperience}
            onChange={(e) => {
              updateAnswers({ yearsExperience: Number(e.target.value) });
              setErrors((prev) => {
                const { yearsExperience: _, ...rest } = prev;
                return rest;
              });
            }}
          />
          {errors.yearsExperience && (
            <p className="text-sm text-destructive">{errors.yearsExperience}</p>
          )}
        </div>
      </Card>

      <div className="flex justify-end gap-3">
        <Button onClick={handleNext} size="lg">
          Next
        </Button>
      </div>
    </div>
  );
}
