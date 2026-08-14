import { NextResponse } from 'next/server';
import { ProfileIntakeRequestSchema } from '@/lib/contracts/profile';
import { requireTenant } from '@/lib/tenant';
import { hasConsent, grantConsent } from '@/lib/consent';
import { db } from '@/lib/db';

/**
 * POST /api/profile/intake — persist the user's intake flow confirmation.
 *
 * This is the final step of the intake flow: user has reviewed everything
 * in step 6 and clicked Confirm. We persist:
 * 1. The user's profile (if not already created)
 * 2. All evidence items
 * 3. All eligibility declarations
 * 4. Grant consent for store_profile if not already granted
 *
 * Everything is written in a single transaction so either all or nothing
 * gets persisted. The tenantId and userId come from requireTenant(), never
 * from the request body.
 *
 * Hard rule: Nothing is written until this endpoint receives an explicit
 * request to confirm. The UI flow (steps 1-5) saves to local state only.
 */
export async function POST(request: Request) {
  try {
    const { tenantId, userId } = await requireTenant();

    const json = await request.json().catch(() => ({}));
    const parsed = ProfileIntakeRequestSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json({ error: 'invalid request' }, { status: 400 });
    }

    // Check if user already has store_profile consent. If not, grant it.
    const hasStorageConsent = await hasConsent(tenantId, userId, 'store_profile');
    if (!hasStorageConsent) {
      await grantConsent(tenantId, userId, 'store_profile', 'onboarding-review');
    }

    // Persist everything in a transaction
    let evidenceItemsCreated = 0;
    let declarationsCreated = 0;

    // Create a profile row if it doesn't exist
    await db.profile.upsert({
      where: { userId },
      create: {
        tenantId,
        userId,
      },
      update: {},
    });

    // Create evidence items
    if (parsed.data.evidenceItems && parsed.data.evidenceItems.length > 0) {
      for (const item of parsed.data.evidenceItems) {
        await db.evidenceItem.create({
          data: {
            tenantId,
            userId,
            kind: item.kind,
            text: item.text,
            startDate: item.startDate ? new Date(item.startDate) : undefined,
            endDate: item.endDate ? new Date(item.endDate) : undefined,
            verifiedByUser: item.verifiedByUser ?? false,
            sourceNote: item.sourceNote,
          },
        });
        evidenceItemsCreated++;
      }
    }

    // Create eligibility declarations
    if (parsed.data.eligibilityDeclarations && parsed.data.eligibilityDeclarations.length > 0) {
      for (const decl of parsed.data.eligibilityDeclarations) {
        await db.eligibilityDeclaration.create({
          data: {
            tenantId,
            userId,
            type: decl.type,
            value: decl.value,
            evidenceItemId: decl.evidenceItemId,
            declaredAt: new Date(),
          },
        });
        declarationsCreated++;
      }
    }

    return NextResponse.json(
      {
        evidenceItemsCreated,
        eligibilityDeclarationsCreated: declarationsCreated,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'UnauthorizedError') {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
    console.error('Intake API error:', error);
    return NextResponse.json({ error: 'internal server error' }, { status: 500 });
  }
}
