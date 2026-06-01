export type FraudFlag =
  | 'large_transaction'
  | 'velocity_breach'
  | 'currency_anomaly';

export type RecommendedAction = 'NONE' | 'REVIEW' | 'SUSPEND' | 'CLOSE';

export interface TransactionSummary {
  totalDebit: number;
  totalCredit: number;
  averageTransactionAmount: number;
  largestSingleTransaction: number;
  transactionFrequencyPerDay: number;
  transactionCount: number;
}

export interface AnalysisResult {
  customerId: string;
  riskScore: number;
  flags: FraudFlag[];
  summary: TransactionSummary;
  recommendedAction: RecommendedAction;
  analyzedAt: string;
}

export interface AgentReport {
  runAt: string;
  customersAnalyzed: number;
  customersReviewed: number;
  customersSuspended: number;
  customersClosed: number;
  transactionsFlagged: number;
  purgedTransactions: number;
  errors: string[];
}

export interface PurgeReport {
  purgedTransactions: number;
  errors: string[];
}
