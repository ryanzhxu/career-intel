'use client';

import { createContext, useContext, useState, useCallback } from 'react';
import type { IntakeAnswers } from '@/lib/intake';

interface IntakeFormContextType {
  answers: Partial<IntakeAnswers>;
  updateAnswers: (partial: Partial<IntakeAnswers>) => void;
  resetAnswers: () => void;
}

const IntakeFormContext = createContext<IntakeFormContextType | undefined>(undefined);

export function IntakeFormProvider({ children }: { children: React.ReactNode }) {
  const [answers, setAnswers] = useState<Partial<IntakeAnswers>>({});

  const updateAnswers = useCallback((partial: Partial<IntakeAnswers>) => {
    setAnswers((prev) => ({ ...prev, ...partial }));
  }, []);

  const resetAnswers = useCallback(() => {
    setAnswers({});
  }, []);

  return (
    <IntakeFormContext.Provider value={{ answers, updateAnswers, resetAnswers }}>
      {children}
    </IntakeFormContext.Provider>
  );
}

export function useIntakeForm() {
  const context = useContext(IntakeFormContext);
  if (!context) {
    throw new Error('useIntakeForm must be used within IntakeFormProvider');
  }
  return context;
}
