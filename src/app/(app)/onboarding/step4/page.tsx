'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useIntakeForm } from '../use-intake-form';

const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Contract', 'Freelance', 'Temporary'];

export default function Step4Page() {
  const router = useRouter();
  const { answers, updateAnswers } = useIntakeForm();

  const languages = (answers.languages as string[]) || [];
  const salaryFloor = answers.salaryFloor ?? '';
  const salaryCurrency = (answers.salaryCurrency as string) || 'USD';
  const employmentTypes = (answers.employmentTypes as string[]) || [];

  const [languageInput, setLanguageInput] = useState('');

  const handleAddLanguage = () => {
    if (languageInput.trim()) {
      updateAnswers({
        languages: [...languages, languageInput.trim()],
      });
      setLanguageInput('');
    }
  };

  const handleRemoveLanguage = (index: number) => {
    updateAnswers({
      languages: languages.filter((_, i) => i !== index),
    });
  };

  const handleToggleEmploymentType = (type: string) => {
    if (employmentTypes.includes(type)) {
      updateAnswers({
        employmentTypes: employmentTypes.filter((t) => t !== type),
      });
    } else {
      updateAnswers({
        employmentTypes: [...employmentTypes, type],
      });
    }
  };

  const handleNext = () => {
    router.push('/onboarding/step5');
  };

  const handleBack = () => {
    router.push('/onboarding/step3');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold">Step 4 of 6</h2>
          <p className="text-sm text-muted-foreground">Hard Constraints</p>
        </div>
        <div className="text-xs text-muted-foreground">75% complete</div>
      </div>

      <Card className="p-6 space-y-6">
        <div className="space-y-2">
          <Label>Languages</Label>
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input
                placeholder="e.g., English (fluent), Spanish (conversational)"
                value={languageInput}
                onChange={(e) => setLanguageInput(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === 'Enter') {
                    handleAddLanguage();
                    e.preventDefault();
                  }
                }}
              />
              <Button onClick={handleAddLanguage} variant="outline" size="sm">
                Add
              </Button>
            </div>
            {languages.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {languages.map((lang, idx) => (
                  <div
                    key={idx}
                    className="inline-flex items-center gap-2 px-3 py-1 bg-secondary text-secondary-foreground rounded-full text-sm"
                  >
                    {lang}
                    <button
                      onClick={() => handleRemoveLanguage(idx)}
                      className="text-xs hover:text-destructive"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Salary Floor (Optional)</Label>
          <div className="flex gap-2">
            <Input
              type="number"
              placeholder="Minimum annual salary"
              value={salaryFloor}
              onChange={(e) => updateAnswers({ salaryFloor: Number(e.target.value) || undefined })}
              className="flex-1"
            />
            <select
              value={salaryCurrency}
              onChange={(e) => updateAnswers({ salaryCurrency: e.target.value })}
              className="px-3 py-2 border border-input rounded-md bg-background text-foreground"
            >
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
              <option value="CAD">CAD</option>
              <option value="AUD">AUD</option>
              <option value="SGD">SGD</option>
              <option value="JPY">JPY</option>
              <option value="INR">INR</option>
            </select>
          </div>
        </div>

        <div className="space-y-3">
          <Label>Employment Types (Optional)</Label>
          <div className="grid grid-cols-2 gap-3">
            {EMPLOYMENT_TYPES.map((type) => (
              <label key={type} className="flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={employmentTypes.includes(type)}
                  onChange={() => handleToggleEmploymentType(type)}
                  className="mr-2"
                />
                <span className="text-sm">{type}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="border-t pt-4">
          <p className="text-xs text-muted-foreground">
            These constraints are optional — you can leave them blank for a broader search.
            Fill them in if you have specific requirements.
          </p>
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
