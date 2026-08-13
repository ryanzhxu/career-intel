// STUB — no business logic. Later tasks implement single-listing lookup.
import { NextResponse } from 'next/server';
import { ListingRequestSchema } from '@/lib/contracts/listings';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  ListingRequestSchema.safeParse(params);

  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
