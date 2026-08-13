// STUB — no business logic. Later tasks implement saved-search persistence.
import { NextResponse } from 'next/server';
import { SavedSearchRequestSchema } from '@/lib/contracts/search';

export async function POST(request: Request) {
  const json = await request.json().catch(() => ({}));
  SavedSearchRequestSchema.safeParse(json);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
