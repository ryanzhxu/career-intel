// Audit event logging
// Must never throw - wraps in try/catch to prevent audit failures from breaking user actions
import { db } from './db';

export async function logAudit(params: {
  tenantId: string;
  userId?: string;
  action: string;
  target?: string;
  metadata?: unknown;
}): Promise<void> {
  try {
    await db.auditEvent.create({
      data: {
        tenantId: params.tenantId,
        userId: params.userId,
        action: params.action,
        target: params.target,
        metadata: params.metadata as any,
      },
    });
  } catch (error) {
    console.error('Failed to log audit event:', error);
  }
}
