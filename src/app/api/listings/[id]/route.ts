import { NextResponse } from 'next/server';
import { ListingResponseSchema } from '@/lib/contracts/listings';
import { requireTenant, UnauthorizedError } from '@/lib/tenant';
import { db } from '@/lib/db';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // Resolve identity through requireTenant only
    const { tenantId } = await requireTenant();

    const params = await context.params;
    const { id } = params;

    if (!id || typeof id !== 'string') {
      return NextResponse.json({ error: 'Invalid listing ID' }, { status: 400 });
    }

    // Get the listing
    const listing = await db.jobListing.findUnique({
      where: { id },
    });

    if (!listing) {
      return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    }

    // Verify tenant access: user must have an assessment for this listing
    const assessment = await db.opportunityAssessment.findFirst({
      where: {
        jobListingId: id,
        tenantId,
      },
    });

    if (!assessment) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    // Build response
    const response = {
      id: listing.id,
      title: listing.title,
      companyName: listing.companyName,
      locationText: listing.locationText,
      countryCode: listing.countryCode,
      postedAt: listing.postedAt?.toISOString() ?? null,
      lastSeenAt: listing.lastSeenAt.toISOString(),
      descriptionText: listing.descriptionText,
      applyUrl: listing.applyUrl,
      closedAt: listing.closedAt?.toISOString() ?? null,
    };

    // Validate response shape
    const responseValidation = ListingResponseSchema.safeParse(response);
    if (!responseValidation.success) {
      return NextResponse.json(
        { error: 'Invalid response format' },
        { status: 500 }
      );
    }

    return NextResponse.json(response);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.error('Listing detail error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch listing' },
      { status: 500 }
    );
  }
}
