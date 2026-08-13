// STUB — no business logic. Later tasks implement data export requests.
import { NextResponse } from 'next/server';
import { PrivacyExportRequestSchema } from '@/lib/contracts/privacy';

export async function POST(request: Request) {
  const json = await request.json().catch(() => ({}));
  PrivacyExportRequestSchema.safeParse(json);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
