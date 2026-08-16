import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getCorridor } from '@/lib/corridor';
import { CorridorRequestSchema, CorridorResponseSchema, type CorridorResponse } from '@/lib/contracts/corridor';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const raw = Object.fromEntries(searchParams.entries());

  // Parse and validate query parameters
  const parseResult = CorridorRequestSchema.safeParse(raw);
  if (!parseResult.success) {
    return NextResponse.json({ error: 'Invalid request parameters' }, { status: 400 });
  }

  const { originCountry, destinationCountry } = parseResult.data;

  // Fetch corridor data
  const result = await getCorridor(db, originCountry, destinationCountry);

  // sourcePublishedAt passes through as-is, including null. It is nullable
  // by design (no visible publish date on the source page is a real state,
  // not missing data to paper over) — never coerce it to '' or any other
  // placeholder. See the comment on CorridorResponseSchema.
  const routes = result.routes;

  const response: CorridorResponse = {
    originCountry,
    destinationCountry,
    status: result.status,
    lastReviewedAt: result.corridor?.lastReviewedAt || '',
    reviewerName: result.corridor?.reviewerName || '',
    routes,
  };

  // Validate response against schema
  const responseValidation = CorridorResponseSchema.safeParse(response);
  if (!responseValidation.success) {
    console.error('Response validation failed:', responseValidation.error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }

  return NextResponse.json(response, { status: 200 });
}
