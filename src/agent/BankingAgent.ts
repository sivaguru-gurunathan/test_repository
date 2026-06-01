import { getAllCustomers } from '../db/readOperations';
import { analyzeCustomerTransactions } from '../analysis/transactionAnalyzer';
import { updateCustomerRiskScore, updateAccountStatus } from '../db/updateOperations';
import { softDeleteCustomer, archiveAndDeleteOldTransactions } from '../db/deleteOperations';
import { buildCustomerContext } from './ContextBuilder';
import { AgentReport, AnalysisResult, PurgeReport } from '../models/AnalysisResult';
import { STALE_TX_DAYS } from '../utils/constants';
import { logger } from '../utils/logger';

export class BankingAgent {
  async runFullAnalysisCycle(): Promise<AgentReport> {
    logger.info('=== BankingAgent: runFullAnalysisCycle started ===');

    const report: AgentReport = {
      runAt: new Date().toISOString(),
      customersAnalyzed: 0,
      customersReviewed: 0,
      customersSuspended: 0,
      customersClosed: 0,
      transactionsFlagged: 0,
      purgedTransactions: 0,
      errors: [],
    };

    const customers = await getAllCustomers();
    report.customersAnalyzed = customers.length;

    for (const customer of customers) {
      if (customer.accountStatus === 'CLOSED') continue;

      try {
        const context = await buildCustomerContext(customer);
        logger.info(
          `Analyzing ${customer.customerId} (${customer.name}) — KYC: ${context.kycStatus}, accountAge: ${context.accountAgeDays}d`
        );

        const result = await analyzeCustomerTransactions(customer.customerId);

        await updateCustomerRiskScore(
          customer.customerId,
          customer.accountNumber,
          result.riskScore,
          new Date().toISOString()
        );

        if (result.recommendedAction === 'REVIEW') {
          report.customersReviewed++;
        } else if (result.recommendedAction === 'SUSPEND') {
          await updateAccountStatus(
            customer.customerId,
            customer.accountNumber,
            'SUSPENDED'
          );
          report.customersSuspended++;
          logger.warn(`Suspended account: ${customer.customerId}`);
        } else if (result.recommendedAction === 'CLOSE') {
          await softDeleteCustomer(customer.customerId, customer.accountNumber);
          report.customersClosed++;
          logger.warn(`Soft-deleted account: ${customer.customerId}`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        report.errors.push(`Customer ${customer.customerId}: ${msg}`);
        logger.error(`Error processing customer ${customer.customerId}`, err);
      }
    }

    const purgeReport = await this.purgeStaleData();
    report.purgedTransactions = purgeReport.purgedTransactions;
    report.errors.push(...purgeReport.errors);

    logger.info('=== BankingAgent: runFullAnalysisCycle complete ===');
    return report;
  }

  async runSingleCustomerAudit(customerId: string): Promise<AnalysisResult> {
    logger.info(`=== BankingAgent: runSingleCustomerAudit for ${customerId} ===`);
    return analyzeCustomerTransactions(customerId);
  }

  async purgeStaleData(): Promise<PurgeReport> {
    logger.info(`=== BankingAgent: purgeStaleData (>${STALE_TX_DAYS} days) ===`);
    const report: PurgeReport = { purgedTransactions: 0, errors: [] };

    try {
      report.purgedTransactions = await archiveAndDeleteOldTransactions(STALE_TX_DAYS);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      report.errors.push(msg);
      logger.error('purgeStaleData failed', err);
    }

    return report;
  }
}
