// POST /api/search/dual — dual-lane (local + relocation) search orchestration.
//
// Request/response shapes are defined INLINE in this file per T-39's brief.
// src/lib/contracts/ is frozen territory (see AGENTS.md) — this route does
// not add a file there. If a future task needs one, it goes through
// CONTRACT-CHANGES.md.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireTenant, UnauthorizedError } from '@/lib/tenant';
import { runDualLaneSearch, DualLaneNotEntitledError } from '@/lib/search/dual-lane';

const laneCriteriaSchema = z.object({
  keywords: z.array(z.string()).min(1),
  location: z.string().optional(),
  countryCode: z.string().optional(),
});

const DualSearchRequestSchema = z.object({
  savedSearchId: z.string().optional(),
  local: laneCriteriaSchema,
  relocation: laneCriteriaSchema.extend({ countryCode: z.string().min(1) }),
});

export async function POST(request: Request) {
  try {
    // Resolve identity through requireTenant only, never from the body.
    const { tenantId, userId } = await requireTenant();

    const json = await request.json().catch(() => ({}));
    const parseResult = DualSearchRequestSchema.safeParse(json);
    if (!parseResult.success) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }

    const result = await runDualLaneSearch(tenantId, userId, parseResult.data);

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (error instanceof DualLaneNotEntitledError) {
      return NextResponse.json(
        { error: 'Dual-lane search not available on this plan', reason: error.reason },
        { status: 403 }
      );
    }

    console.error('Dual-lane search error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Dual-lane search failed' },
      { status: 500 }
    );
  }
}
