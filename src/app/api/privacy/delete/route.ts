import { NextResponse } from 'next/server';
import { PrivacyDeleteRequestSchema, PrivacyDeleteResponseSchema } from '@/lib/contracts/privacy';
import { requireTenant } from '@/lib/tenant';
import { deleteUserData } from '@/lib/delete';
import { db } from '@/lib/db';

export async function POST(request: Request) {
  try {
    const { tenantId, userId } = await requireTenant(request as any);

    const json = await request.json().catch(() => ({}));
    const validationResult = PrivacyDeleteRequestSchema.safeParse(json);

    if (!validationResult.success) {
      return NextResponse.json(
        { error: 'Invalid request', issues: validationResult.error.issues },
        { status: 400 }
      );
    }

    // Delete the user's data
    await deleteUserData(tenantId, userId);

    // Retrieve the DeleteRequest that was created
    const deleteRequest = await db.deleteRequest.findFirst({
      where: {
        tenantId,
        userId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!deleteRequest) {
      return NextResponse.json(
        { error: 'Delete request not found' },
        { status: 500 }
      );
    }

    const response = {
      id: deleteRequest.id,
      requestedAt: deleteRequest.requestedAt.toISOString(),
      completedAt: deleteRequest.completedAt?.toISOString() ?? null,
    };

    // Validate response schema
    const responseValidation = PrivacyDeleteResponseSchema.safeParse(response);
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

    console.error('Delete error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
