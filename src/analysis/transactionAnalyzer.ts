import { getTransactionsByCustomer } from '../db/readOperations';
import { Transaction } from '../models/Transaction';
import { AnalysisResult, TransactionSummary } from '../models/AnalysisResult';
import { runFraudRules } from './fraudDetector';
import { computeRiskScore, determineRecommendedAction } from './riskEngine';
import { logger } from '../utils/logger';

const RECENT_TX_LIMIT = 30;

function buildSummary(transactions: Transaction[]): TransactionSummary {
  if (transactions.length === 0) {
    return {
      totalDebit: 0,
      totalCredit: 0,
      averageTransactionAmount: 0,
      largestSingleTransaction: 0,
      transactionFrequencyPerDay: 0,
      transactionCount: 0,
    };
  }

  let totalDebit = 0;
  let totalCredit = 0;
  let largestSingleTransaction = 0;

  for (const tx of transactions) {
    if (tx.type === 'DEBIT' || tx.type === 'TRANSFER') {
      totalDebit += tx.amount;
    } else {
      totalCredit += tx.amount;
    }
    if (tx.amount > largestSingleTransaction) largestSingleTransaction = tx.amount;
  }

  const totalAmount = transactions.reduce((s, tx) => s + tx.amount, 0);
  const averageTransactionAmount = totalAmount / transactions.length;

  const timestamps = transactions.map((tx) => new Date(tx.timestamp).getTime());
  const minTs = Math.min(...timestamps);
  const maxTs = Math.max(...timestamps);
  const spanDays = Math.max(1, (maxTs - minTs) / (1000 * 60 * 60 * 24));
  const transactionFrequencyPerDay = transactions.length / spanDays;

  return {
    totalDebit,
    totalCredit,
    averageTransactionAmount,
    largestSingleTransaction,
    transactionFrequencyPerDay,
    transactionCount: transactions.length,
  };
}

export async function analyzeCustomerTransactions(
  customerId: string
): Promise<AnalysisResult> {
  logger.debug(`analyzeCustomerTransactions: ${customerId}`);

  const transactions = await getTransactionsByCustomer(customerId, RECENT_TX_LIMIT);
  const summary = buildSummary(transactions);
  const { flags } = runFraudRules(transactions);
  const riskScore = computeRiskScore(flags);
  const recommendedAction = determineRecommendedAction(riskScore);

  logger.info(
    `Customer ${customerId} — riskScore: ${riskScore}, flags: [${flags.join(', ')}], action: ${recommendedAction}`
  );

  return {
    customerId,
    riskScore,
    flags,
    summary,
    recommendedAction,
    analyzedAt: new Date().toISOString(),
  };
}
