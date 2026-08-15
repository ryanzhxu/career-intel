import { NextResponse } from 'next/server';
import { ListingsRequestSchema, ListingsResponseSchema } from '@/lib/contracts/listings';
import { requireTenant, UnauthorizedError } from '@/lib/tenant';
import { db } from '@/lib/db';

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

    // Map to response format
    const items = listings.map((listing) => ({
      id: listing.id,
      title: listing.title,
      companyName: listing.companyName,
      locationText: listing.locationText,
      countryCode: listing.countryCode,
      postedAt: listing.postedAt?.toISOString() ?? null,
      lastSeenAt: listing.lastSeenAt.toISOString(),
    }));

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
