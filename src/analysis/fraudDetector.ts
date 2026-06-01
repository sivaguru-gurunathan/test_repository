import { Transaction } from '../models/Transaction';
import { FraudFlag } from '../models/AnalysisResult';
import {
  FRAUD_THRESHOLD_AMOUNT,
  VELOCITY_WINDOW_HOURS,
  VELOCITY_MAX_TRANSACTIONS,
  CURRENCY_ANOMALY_THRESHOLD,
} from '../utils/constants';

export function detectLargeTransaction(transactions: Transaction[]): boolean {
  return transactions.some((tx) => tx.amount > FRAUD_THRESHOLD_AMOUNT);
}

export function detectVelocityBreach(transactions: Transaction[]): boolean {
  if (transactions.length < VELOCITY_MAX_TRANSACTIONS) return false;

  const windowMs = VELOCITY_WINDOW_HOURS * 60 * 60 * 1000;
  const timestamps = transactions
    .map((tx) => new Date(tx.timestamp).getTime())
    .sort((a, b) => a - b);

  for (let i = VELOCITY_MAX_TRANSACTIONS - 1; i < timestamps.length; i++) {
    const windowStart = timestamps[i - (VELOCITY_MAX_TRANSACTIONS - 1)];
    const windowEnd = timestamps[i];
    if (windowEnd - windowStart <= windowMs) return true;
  }
  return false;
}

export function detectCurrencyAnomaly(transactions: Transaction[]): boolean {
  const currencies = new Set(transactions.map((tx) => tx.currency));
  return currencies.size > CURRENCY_ANOMALY_THRESHOLD;
}

export function runFraudRules(
  transactions: Transaction[]
): { flags: FraudFlag[]; ruleHits: Record<FraudFlag, boolean> } {
  const ruleHits: Record<FraudFlag, boolean> = {
    large_transaction: detectLargeTransaction(transactions),
    velocity_breach: detectVelocityBreach(transactions),
    currency_anomaly: detectCurrencyAnomaly(transactions),
  };

  const flags = (Object.keys(ruleHits) as FraudFlag[]).filter((k) => ruleHits[k]);
  return { flags, ruleHits };
}
