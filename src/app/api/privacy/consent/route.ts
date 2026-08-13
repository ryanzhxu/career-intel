import { NextResponse } from 'next/server';
import { PrivacyConsentRequestSchema, PrivacyConsentResponseSchema } from '@/lib/contracts/privacy';
import { requireTenant } from '@/lib/tenant';
import { grantConsent, revokeConsent, listConsents } from '@/lib/consent';
import { db } from '@/lib/db';

export async function POST(request: Request) {
  try {
    const { tenantId, userId } = await requireTenant(request as any);

    const json = await request.json().catch(() => ({}));
    const validationResult = PrivacyConsentRequestSchema.safeParse(json);

    if (!validationResult.success) {
      return NextResponse.json(
        { error: 'Invalid request', issues: validationResult.error.issues },
        { status: 400 }
      );
    }

    const { scope, grant } = validationResult.data;

    // Grant or revoke consent
    if (grant) {
      await grantConsent(tenantId, userId, scope, 'api_request');
    } else {
      await revokeConsent(tenantId, userId, scope);
    }

    // Retrieve the ConsentGrant record
    const consentGrant = await db.consentGrant.findFirst({
      where: {
        tenantId,
        userId,
        scope,
      },
      orderBy: {
        updatedAt: 'desc',
      },
    });

    if (!consentGrant) {
      return NextResponse.json(
        { error: 'Consent grant not found' },
        { status: 500 }
      );
    }

    const response = {
      id: consentGrant.id,
      scope: consentGrant.scope,
      grantedAt: consentGrant.grantedAt.toISOString(),
      revokedAt: consentGrant.revokedAt?.toISOString() ?? null,
    };

    // Validate response schema
    const responseValidation = PrivacyConsentResponseSchema.safeParse(response);
    if (!responseValidation.success) {
      return NextResponse.json(
        { error: 'Invalid response', issues: responseValidation.error.issues },
        { status: 500 }
      );
    }

    return NextResponse.json(response, { status: 200 });
  } catch (error: any) {
    if (error.name === 'UnauthorizedError') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.error('Consent error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
