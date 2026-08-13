// STUB — no business logic. Later tasks implement gate evaluation retrieval.
import { NextResponse } from 'next/server';
import { AssessmentRequestSchema } from '@/lib/contracts/assessment';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  AssessmentRequestSchema.safeParse(params);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
