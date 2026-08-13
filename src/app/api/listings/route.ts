// STUB — no business logic. Later tasks implement listing search/filtering.
import { NextResponse } from 'next/server';
import { ListingsRequestSchema } from '@/lib/contracts/listings';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const raw = Object.fromEntries(searchParams.entries());
  ListingsRequestSchema.safeParse(raw);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
