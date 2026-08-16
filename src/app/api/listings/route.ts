import { NextResponse } from 'next/server';
import { ListingsRequestSchema, ListingsResponseSchema } from '@/lib/contracts/listings';
import { requireTenant, UnauthorizedError } from '@/lib/tenant';
import { db } from '@/lib/db';
import { getEntitlements } from '@/lib/entitlements';
import { isExceptionalMatch } from '@/lib/matching/teaser';

const MASKED_TITLE = 'Exceptional match — upgrade to view';
const MASKED_COMPANY = 'Upgrade to view';

export async function GET(request: Request) {
  try {
    // Resolve identity through requireTenant only
    const { tenantId } = await requireTenant();

    // Parse query parameters
    const { searchParams } = new URL(request.url);
    const raw = Object.fromEntries(searchParams.entries());

    // Coerce numeric params
    const parseData = {
      ...raw,
      page: raw.page ? parseInt(raw.page as string, 10) : 1,
      pageSize: raw.pageSize ? parseInt(raw.pageSize as string, 10) : 20,
    };

    const parseResult = ListingsRequestSchema.safeParse(parseData);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: 'Invalid request' },
        { status: 400 }
      );
    }

    const { searchRunId, countryCode, employmentType, page, pageSize } = parseResult.data;

    // Build query filters
    // Note: JobListing has no tenantId, so we scope via OpportunityAssessment
    const whereClause: any = {};

    if (searchRunId) {
      whereClause.opportunityAssessments = {
        some: { searchRunId, tenantId },
      };
    } else {
      // If no searchRunId provided, still scope by tenant via assessments
      whereClause.opportunityAssessments = {
        some: { tenantId },
      };
    }

    if (countryCode) {
      whereClause.countryCode = countryCode;
    }

    if (employmentType) {
      whereClause.employmentType = employmentType;
    }

    // Get total count
    const total = await db.jobListing.count({
      where: whereClause,
    });

    // Get paginated results
    const listings = await db.jobListing.findMany({
      where: whereClause,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { lastSeenAt: 'desc' },
    });

    // Determine, per listing, whether it's an exceptional match that should
    // be masked for this tenant's plan. One batched query for the whole page
    // rather than one query per listing. If entitlements can't be resolved
    // (e.g. the tenant's Plan row is missing), default to masking — the
    // conservative failure mode is hiding a match, not silently exposing a
    // paid feature, and this must never take down listings entirely.
    let seeTopMatchesUnblurred = false;
    try {
      seeTopMatchesUnblurred = (await getEntitlements(tenantId)).seeTopMatchesUnblurred;
    } catch {
      seeTopMatchesUnblurred = false;
    }

    const assessmentsByListingId = new Map<string, boolean>();
    if (!seeTopMatchesUnblurred && listings.length > 0) {
      const assessments = await db.opportunityAssessment.findMany({
        where: {
          tenantId,
          jobListingId: { in: listings.map((listing) => listing.id) },
          ...(searchRunId ? { searchRunId } : {}),
        },
        include: { factorScores: true },
        orderBy: { createdAt: 'desc' },
      });
      // Multiple assessments can exist per listing (re-assessed across
      // search runs) — orderBy above means the first one seen per listing
      // here is the most recent, matching the pattern already used in
      // src/lib/opportunity-assessment-lookup.ts.
      for (const assessment of assessments) {
        if (!assessmentsByListingId.has(assessment.jobListingId)) {
          assessmentsByListingId.set(assessment.jobListingId, isExceptionalMatch(assessment));
        }
      }
    }

    // Map to response format. Masking happens here, server-side, before the
    // response is built — a masked listing's real title/company never
    // leaves the server, this is not a CSS-only blur.
    const items = listings.map((listing) => {
      const masked = assessmentsByListingId.get(listing.id) ?? false;
      return {
        id: listing.id,
        title: masked ? MASKED_TITLE : listing.title,
        companyName: masked ? MASKED_COMPANY : listing.companyName,
        locationText: listing.locationText,
        countryCode: listing.countryCode,
        postedAt: listing.postedAt?.toISOString() ?? null,
        lastSeenAt: listing.lastSeenAt.toISOString(),
        masked,
      };
    });

    const response = {
      items,
      page,
      pageSize,
      total,
    };

    // Validate response shape
    const responseValidation = ListingsResponseSchema.safeParse(response);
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

    console.error('Listings error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch listings' },
      { status: 500 }
    );
  }
}
