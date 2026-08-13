// STUB — no business logic. Later tasks implement profile persistence.
import { NextResponse } from 'next/server';
import { ProfileRequestSchema } from '@/lib/contracts/profile';

export async function POST(request: Request) {
  const json = await request.json().catch(() => ({}));
  ProfileRequestSchema.safeParse(json);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
