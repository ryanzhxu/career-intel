// STUB — no business logic. Later tasks implement consent grant/revoke.
import { NextResponse } from 'next/server';
import { PrivacyConsentRequestSchema } from '@/lib/contracts/privacy';

export async function POST(request: Request) {
  const json = await request.json().catch(() => ({}));
  PrivacyConsentRequestSchema.safeParse(json);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
