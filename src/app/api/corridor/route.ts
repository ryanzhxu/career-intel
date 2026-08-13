// STUB — no business logic. Later tasks implement corridor lookup.
import { NextResponse } from 'next/server';
import { CorridorRequestSchema } from '@/lib/contracts/corridor';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const raw = Object.fromEntries(searchParams.entries());
  CorridorRequestSchema.safeParse(raw);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
