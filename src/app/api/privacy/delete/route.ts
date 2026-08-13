// STUB — no business logic. Later tasks implement data deletion requests.
import { NextResponse } from 'next/server';
import { PrivacyDeleteRequestSchema } from '@/lib/contracts/privacy';

export async function POST(request: Request) {
  const json = await request.json().catch(() => ({}));
  PrivacyDeleteRequestSchema.safeParse(json);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
