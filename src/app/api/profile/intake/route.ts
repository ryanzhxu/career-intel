// STUB — no business logic. Later tasks implement evidence/declaration intake.
import { NextResponse } from 'next/server';
import { ProfileIntakeRequestSchema } from '@/lib/contracts/profile';

export async function POST(request: Request) {
  const json = await request.json().catch(() => ({}));
  ProfileIntakeRequestSchema.safeParse(json);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
