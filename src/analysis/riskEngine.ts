import { FraudFlag, RecommendedAction } from '../models/AnalysisResult';

const RULE_WEIGHTS: Record<FraudFlag, number> = {
  large_transaction: 30,
  velocity_breach: 40,
  currency_anomaly: 20,
};

export function computeRiskScore(flags: FraudFlag[], baseScore = 0): number {
  const flagScore = flags.reduce((acc, flag) => acc + RULE_WEIGHTS[flag], 0);
  return Math.min(100, Math.round(baseScore + flagScore));
}

export function determineRecommendedAction(riskScore: number): RecommendedAction {
  if (riskScore >= 90) return 'CLOSE';
  if (riskScore >= 70) return 'SUSPEND';
  if (riskScore >= 40) return 'REVIEW';
  return 'NONE';
}
