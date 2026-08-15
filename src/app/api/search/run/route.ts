import { NextResponse } from 'next/server';
import { SearchRequestSchema, SearchResponseSchema } from '@/lib/contracts/search';
import { requireTenant, UnauthorizedError } from '@/lib/tenant';
import { runSearch } from '@/lib/search/run';

export async function POST(request: Request) {
  try {
    // Resolve identity through requireTenant only, never from body
    const { tenantId, userId } = await requireTenant();

    // Parse and validate request
    const json = await request.json().catch(() => ({}));
    const parseResult = SearchRequestSchema.safeParse(json);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: 'Invalid request' },
        { status: 400 }
      );
    }

    const { mode, criteria, savedSearchId } = parseResult.data;

    // Execute the search
    const result = await runSearch(tenantId, userId, {
      keywords: criteria.keywords,
      location: criteria.location,
      countryCode: criteria.countryCode,
      mode,
      savedSearchId,
    });

    // Validate response shape
    const responseValidation = SearchResponseSchema.safeParse(result);
    if (!responseValidation.success) {
      return NextResponse.json(
        { error: 'Invalid response from search pipeline' },
        { status: 500 }
      );
    }

    // runSearch() catches QuotaExceededError internally rather than throwing
    // it, and reports it as a normal SearchRunResult with a distinct status —
    // see the comment on QuotaExceededError in src/lib/search/run.ts. So the
    // block check happens on the result here, not in the catch block below.
    if (result.status === 'quota_exceeded') {
      return NextResponse.json(
        { ...result, error: 'Results-per-refresh quota exceeded for this plan' },
        { status: 429 }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.error('Search run error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Search failed' },
      { status: 500 }
    );
  }
}
