import { NextResponse } from 'next/server';
import { PrivacyExportRequestSchema, PrivacyExportResponseSchema } from '@/lib/contracts/privacy';
import { requireTenant } from '@/lib/tenant';
import { exportUserData } from '@/lib/export';

export async function POST(request: Request) {
  try {
    const { tenantId, userId } = await requireTenant(request as any);

    const json = await request.json().catch(() => ({}));
    const validationResult = PrivacyExportRequestSchema.safeParse(json);

    if (!validationResult.success) {
      return NextResponse.json(
        { error: 'Invalid request', issues: validationResult.error.issues },
        { status: 400 }
      );
    }

    // Export the user's data
    const exportData = await exportUserData(tenantId, userId);

    // Create JSON response with the exported data
    const response = {
      id: exportData.exportId,
      requestedAt: exportData.requestedAt,
      completedAt: exportData.completedAt,
      fileUrl: null, // In a real system, this would be a signed URL to a stored file
    };

    // Validate response schema
    const responseValidation = PrivacyExportResponseSchema.safeParse(response);
    if (!responseValidation.success) {
      return NextResponse.json(
        { error: 'Invalid response', issues: responseValidation.error.issues },
        { status: 500 }
      );
    }

    // Return the export metadata in response, and include the full data in a special header
    // For now, we'll include the data in the response body
    return NextResponse.json(
      {
        ...response,
        data: exportData.data,
      },
      {
        status: 200,
        headers: {
          'Content-Disposition': `attachment; filename="user-data-export-${exportData.exportId}.json"`,
          'Content-Type': 'application/json',
        },
      }
    );
  } catch (error: any) {
    if (error.name === 'UnauthorizedError') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.error('Export error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
