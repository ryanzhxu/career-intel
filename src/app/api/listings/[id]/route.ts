import { NextResponse } from 'next/server';
import { ListingResponseSchema } from '@/lib/contracts/listings';
import { requireTenant, UnauthorizedError } from '@/lib/tenant';
import { db } from '@/lib/db';
import { getEntitlements } from '@/lib/entitlements';
import { isExceptionalMatch } from '@/lib/matching/teaser';

const MASKED_TITLE = 'Exceptional match — upgrade to view';
const MASKED_COMPANY = 'Upgrade to view';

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

    // Verify tenant access: user must have an assessment for this listing.
    // Most recent first, same convention as findAssessmentId — a listing can
    // have more than one assessment across different search runs.
    const assessment = await db.opportunityAssessment.findFirst({
      where: {
        jobListingId: id,
        tenantId,
      },
      include: { factorScores: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!assessment) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    // Same masking rule as GET /api/listings — if the list would have masked
    // this listing for this tenant's plan, the detail endpoint must too, or
    // the list's masking is trivially bypassed by fetching the (still real)
    // id directly. Defaults to masking if entitlements can't be resolved —
    // see the matching comment in the /api/listings route.
    let seeTopMatchesUnblurred = false;
    try {
      seeTopMatchesUnblurred = (await getEntitlements(tenantId)).seeTopMatchesUnblurred;
    } catch {
      seeTopMatchesUnblurred = false;
    }
    const masked = !seeTopMatchesUnblurred && isExceptionalMatch(assessment);

    // Build response
    const response = {
      id: listing.id,
      title: masked ? MASKED_TITLE : listing.title,
      companyName: masked ? MASKED_COMPANY : listing.companyName,
      locationText: listing.locationText,
      countryCode: listing.countryCode,
      postedAt: listing.postedAt?.toISOString() ?? null,
      lastSeenAt: listing.lastSeenAt.toISOString(),
      descriptionText: masked ? null : listing.descriptionText,
      applyUrl: masked ? null : listing.applyUrl,
      closedAt: listing.closedAt?.toISOString() ?? null,
      masked,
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
