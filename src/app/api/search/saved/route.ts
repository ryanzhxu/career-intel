import { NextResponse } from 'next/server';
import { SavedSearchRequestSchema, SavedSearchResponseSchema } from '@/lib/contracts/search';
import { requireTenant, UnauthorizedError } from '@/lib/tenant';
import { createSavedSearch, updateSavedSearch } from '@/lib/search/saved';

export async function POST(request: Request) {
  try {
    // Resolve identity through requireTenant only, never from body
    const { tenantId, userId } = await requireTenant();

    // Parse and validate request
    const json = await request.json().catch(() => ({}));
    const parseResult = SavedSearchRequestSchema.safeParse(json);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: 'Invalid request' },
        { status: 400 }
      );
    }

    const request_data = parseResult.data;

    // Create or update based on presence of ID
    let result;
    if (request_data.id) {
      result = await updateSavedSearch(tenantId, userId, request_data.id, request_data);
    } else {
      result = await createSavedSearch(tenantId, userId, request_data);
    }

    // Validate response shape
    const responseValidation = SavedSearchResponseSchema.safeParse(result);
    if (!responseValidation.success) {
      return NextResponse.json(
        { error: 'Invalid response from save operation' },
        { status: 500 }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.error('Saved search error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Save failed' },
      { status: 500 }
    );
  }
}
