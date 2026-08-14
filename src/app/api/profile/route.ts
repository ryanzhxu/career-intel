import { NextResponse } from 'next/server';
import { ProfileRequestSchema, ProfileResponseSchema } from '@/lib/contracts/profile';
import { requireTenant } from '@/lib/tenant';
import { db } from '@/lib/db';

/**
 * GET /api/profile — read the user's profile.
 * Uses requireTenant() to resolve identity.
 * Returns 404 if no profile exists for the user.
 */
export async function GET() {
  try {
    const { tenantId, userId } = await requireTenant();

    const profile = await db.profile.findUnique({
      where: { userId },
    });

    if (!profile) {
      return NextResponse.json({ error: 'not found' }, { status: 404 });
    }

    return NextResponse.json(
      {
        id: profile.id,
        headline: profile.headline,
        yearsExperience: profile.yearsExperience,
        currentLocation: profile.currentLocation,
        currencyPreference: profile.currencyPreference,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'UnauthorizedError') {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'internal server error' }, { status: 500 });
  }
}

/**
 * PUT /api/profile — update the user's profile.
 * Uses requireTenant() to resolve identity.
 * Creates profile if it doesn't exist.
 */
export async function PUT(request: Request) {
  try {
    const { tenantId, userId } = await requireTenant();

    const json = await request.json().catch(() => ({}));
    const parsed = ProfileRequestSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json({ error: 'invalid request' }, { status: 400 });
    }

    const profile = await db.profile.upsert({
      where: { userId },
      create: {
        tenantId,
        userId,
        headline: parsed.data.headline,
        yearsExperience: parsed.data.yearsExperience,
        currentLocation: parsed.data.currentLocation,
        currencyPreference: parsed.data.currencyPreference,
      },
      update: {
        headline: parsed.data.headline,
        yearsExperience: parsed.data.yearsExperience,
        currentLocation: parsed.data.currentLocation,
        currencyPreference: parsed.data.currencyPreference,
      },
    });

    return NextResponse.json(
      {
        id: profile.id,
        headline: profile.headline,
        yearsExperience: profile.yearsExperience,
        currentLocation: profile.currentLocation,
        currencyPreference: profile.currencyPreference,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'UnauthorizedError') {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'internal server error' }, { status: 500 });
  }
}

/**
 * POST /api/profile — deprecated. Use PUT instead.
 */
export async function POST(request: Request) {
  const json = await request.json().catch(() => ({}));
  ProfileRequestSchema.safeParse(json);
  return NextResponse.json({ error: 'use PUT to update profile' }, { status: 400 });
}
