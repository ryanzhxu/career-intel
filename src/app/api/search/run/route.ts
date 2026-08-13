// STUB — no business logic. Later tasks implement search execution.
import { NextResponse } from 'next/server';
import { SearchRequestSchema } from '@/lib/contracts/search';

export async function POST(request: Request) {
  const json = await request.json().catch(() => ({}));
  SearchRequestSchema.safeParse(json);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
