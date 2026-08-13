// STUB — no business logic. Later tasks implement tracker persistence.
import { NextResponse } from 'next/server';
import { TrackerRequestSchema } from '@/lib/contracts/tracker';

export async function POST(request: Request) {
  const json = await request.json().catch(() => ({}));
  TrackerRequestSchema.safeParse(json);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
