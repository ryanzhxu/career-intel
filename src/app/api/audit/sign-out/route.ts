import { NextRequest, NextResponse } from 'next/server';
import { logAudit } from '@/lib/audit';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, tenantId } = body;

    if (!userId || !tenantId) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Log the sign-out event
    await logAudit({
      tenantId,
      userId,
      action: 'user_sign_out',
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to log sign-out event:', error);
    // Even if logging fails, return success so sign-out can proceed
    return NextResponse.json({ success: true });
  }
}
