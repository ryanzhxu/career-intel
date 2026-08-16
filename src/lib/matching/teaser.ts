// Whether a listing counts as an "exceptional match" for the free-tier
// upgrade teaser (mask + prompt to upgrade). This app has no single blended
// match score (see DECISIONS.md) — deliberately not inventing one here.
// Instead this uses only signals the scoring pipeline already produces: the
// listing passed every hard eligibility gate, and several of its 8
// FactorScore dimensions carry the 'high' confidence label.
const HIGH_CONFIDENCE_DIMENSIONS_REQUIRED = 4;

export function isExceptionalMatch(assessment: {
  overallGateStatus: string;
  factorScores: { confidence: string }[];
}): boolean {
  if (assessment.overallGateStatus !== 'eligible') return false;
  const highConfidenceCount = assessment.factorScores.filter(
    (score) => score.confidence === 'high'
  ).length;
  return highConfidenceCount >= HIGH_CONFIDENCE_DIMENSIONS_REQUIRED;
}
