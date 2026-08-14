import { IntakeFormProvider } from './use-intake-form';

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <IntakeFormProvider>
      <div className="min-h-screen bg-background">
        <div className="max-w-2xl mx-auto px-4 py-8">
          <header className="mb-8">
            <h1 className="text-3xl font-bold tracking-tight">Build Your Profile</h1>
            <p className="text-muted-foreground mt-2">
              Help us understand your career goals so we can find the right opportunities.
            </p>
          </header>

          {children}
        </div>
      </div>
    </IntakeFormProvider>
  );
}
