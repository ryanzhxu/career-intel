import { NextResponse } from 'next/server';
import { AssessmentResponseSchema } from '@/lib/contracts/assessment';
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
      return NextResponse.json({ error: 'Invalid assessment ID' }, { status: 400 });
    }

    // Get the assessment
    const assessment = await db.opportunityAssessment.findUnique({
      where: { id },
      include: {
        gateEvaluations: true,
        factorScores: true,
      },
    });

    if (!assessment) {
      return NextResponse.json({ error: 'Assessment not found' }, { status: 404 });
    }

    // Verify tenant access
    if (assessment.tenantId !== tenantId) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    // Build response with nested structures
    const response = {
      id: assessment.id,
      jobListingId: assessment.jobListingId,
      searchRunId: assessment.searchRunId,
      overallGateStatus: assessment.overallGateStatus,
      gateEvaluations: assessment.gateEvaluations.map((gate) => ({
        gateRuleKey: gate.gateRuleKey,
        result: gate.result,
        reason: gate.reason,
        evidenceRefs: gate.evidenceRefs,
      })),
      factorScores: assessment.factorScores.map((score) => ({
        dimension: score.dimension,
        value: score.value,
        confidence: score.confidence,
        basis: score.basis,
        explanation: score.explanation,
      })),
      createdAt: assessment.createdAt.toISOString(),
    };

    // Validate response shape
    const responseValidation = AssessmentResponseSchema.safeParse(response);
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

    console.error('Assessment error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch assessment' },
      { status: 500 }
    );
  }
}
