// STUB — no business logic. Later tasks implement document generation.
import { NextResponse } from 'next/server';
import { DocumentsRequestSchema } from '@/lib/contracts/documents';

export async function POST(request: Request) {
  const json = await request.json().catch(() => ({}));
  DocumentsRequestSchema.safeParse(json);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
