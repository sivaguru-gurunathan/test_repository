import { BankingAgent } from './agent/BankingAgent';
import { logger } from './utils/logger';

async function main(): Promise<void> {
  const agent = new BankingAgent();
  const report = await agent.runFullAnalysisCycle();
  logger.info('Agent report:\n' + JSON.stringify(report, null, 2));
}

main().catch((err) => {
  logger.error('Fatal error', err);
  process.exit(1);
});
