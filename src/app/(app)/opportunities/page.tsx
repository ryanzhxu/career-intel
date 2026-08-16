import { Suspense } from 'react';
import { OpportunitiesTable } from './opportunities-table';

interface OpportunitiesPageProps {
  searchParams: Promise<{
    searchRunId?: string | string[];
    countryCode?: string | string[];
    employmentType?: string | string[];
    page?: string | string[];
  }>;
}

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OpportunitiesPage({ searchParams }: OpportunitiesPageProps) {
  const params = await searchParams;

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-6xl mx-auto px-4 py-8">
        <header className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">Opportunities</h1>
          <p className="text-muted-foreground mt-2">
            Job listings retrieved by your searches, with eligibility gates and factor
            scores available on each one.
          </p>
        </header>

        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading opportunities…</p>}>
          <OpportunitiesTable
            initialSearchRunId={firstValue(params.searchRunId)}
            initialCountryCode={firstValue(params.countryCode)}
            initialEmploymentType={firstValue(params.employmentType)}
            initialPage={firstValue(params.page)}
          />
        </Suspense>
      </div>
    </div>
  );
}
