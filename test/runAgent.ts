import { seed } from './seed';
import { BankingAgent } from '../src/agent/BankingAgent';
import { logger } from '../src/utils/logger';

const HIGH_RISK_CUSTOMER_ID = 'C004';

async function main(): Promise<void> {
  const agent = new BankingAgent();

  // ── Step 1: Seed ──────────────────────────────────────────────────────────
  console.log('\n=== SEEDING DATABASE ===');
  try {
    await seed();
  } catch (err) {
    logger.error('Seeding failed — aborting', err);
    process.exit(1);
  }

  // ── Step 2: Full analysis cycle ───────────────────────────────────────────
  console.log('\n=== RUNNING FULL ANALYSIS CYCLE ===');
  let agentReport;
  try {
    agentReport = await agent.runFullAnalysisCycle();
  } catch (err) {
    logger.error('Full analysis cycle failed', err);
    process.exit(1);
  }

  // ── Step 3: Print agent report ────────────────────────────────────────────
  console.log('\n=== AGENT REPORT ===');
  console.log(JSON.stringify(agentReport, null, 2));

  // ── Step 4: Targeted single-customer audit ────────────────────────────────
  console.log(`\n=== TARGETED AUDIT: ${HIGH_RISK_CUSTOMER_ID} ===`);
  try {
    const auditResult = await agent.runSingleCustomerAudit(HIGH_RISK_CUSTOMER_ID);
    console.log(JSON.stringify(auditResult, null, 2));
  } catch (err) {
    logger.error(`Targeted audit failed for ${HIGH_RISK_CUSTOMER_ID}`, err);
  }

  // ── Step 5: Purge stale data ──────────────────────────────────────────────
  console.log('\n=== PURGING STALE DATA ===');
  try {
    const purgeReport = await agent.purgeStaleData();
    console.log(JSON.stringify(purgeReport, null, 2));
  } catch (err) {
    logger.error('Purge failed', err);
  }

  // ── Step 6: Summary table ─────────────────────────────────────────────────
  console.log('\n=== FINAL SUMMARY ===');
  console.table({
    customersAnalyzed: agentReport.customersAnalyzed,
    customersReviewed: agentReport.customersReviewed,
    customersSuspended: agentReport.customersSuspended,
    customersClosed: agentReport.customersClosed,
    transactionsFlagged: agentReport.transactionsFlagged,
    purgedTransactions: agentReport.purgedTransactions,
    errors: agentReport.errors.length,
  });
}

main().catch((err) => {
  logger.error('Fatal error in runAgent', err);
  process.exit(1);
});
