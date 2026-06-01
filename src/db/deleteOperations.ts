import { DeleteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { docClient } from './dynamoClient';
import { CUSTOMERS_TABLE, TRANSACTIONS_TABLE, MAX_CONCURRENT_DELETES } from '../utils/constants';
import { logger } from '../utils/logger';
import { getTransactionsByCustomer, getTransactionsOlderThan, getCustomerByKey } from './readOperations';
import { updateAccountStatus } from './updateOperations';

export async function deleteTransaction(
  transactionId: string,
  customerId: string
): Promise<void> {
  logger.info(`deleteTransaction: ${transactionId} for customer ${customerId}`);

  await docClient.send(
    new DeleteCommand({
      TableName: TRANSACTIONS_TABLE,
      Key: { transactionId, customerId },
      ConditionExpression: '#s = :rejected',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: { ':rejected': 'REJECTED' },
    })
  );
}

export async function archiveAndDeleteOldTransactions(olderThanDays: number): Promise<number> {
  const cutoffDate = new Date(
    Date.now() - olderThanDays * 24 * 60 * 60 * 1000
  ).toISOString();

  logger.info(`archiveAndDeleteOldTransactions: cutoff=${cutoffDate}`);

  const stale = await getTransactionsOlderThan(cutoffDate);
  if (stale.length === 0) {
    logger.info('No stale rejected transactions found');
    return 0;
  }

  let deleted = 0;

  for (let i = 0; i < stale.length; i += MAX_CONCURRENT_DELETES) {
    const batch = stale.slice(i, i + MAX_CONCURRENT_DELETES);
    const results = await Promise.allSettled(
      batch.map(async (tx) => {
        logger.debug(
          `[AUDIT] Deleting tx ${tx.transactionId} | customer ${tx.customerId} | amount ${tx.amount} | ts ${tx.timestamp}`
        );
        await deleteTransaction(tx.transactionId, tx.customerId);
      })
    );

    for (const r of results) {
      if (r.status === 'fulfilled') {
        deleted++;
      } else {
        logger.error('Failed to delete transaction', r.reason);
      }
    }
  }

  logger.info(`archiveAndDeleteOldTransactions: deleted ${deleted}/${stale.length}`);
  return deleted;
}

export async function deleteClosedCustomerData(
  customerId: string,
  accountNumber: string
): Promise<void> {
  const customer = await getCustomerByKey(customerId, accountNumber);
  if (!customer) throw new Error(`Customer not found: ${customerId}`);
  if (customer.accountStatus !== 'CLOSED') {
    throw new Error(
      `Cannot delete customer ${customerId} — accountStatus is ${customer.accountStatus}, expected CLOSED`
    );
  }

  logger.info(`[AUDIT] deleteClosedCustomerData: removing all data for ${customerId}`);

  const transactions = await getTransactionsByCustomer(customerId);

  for (let i = 0; i < transactions.length; i += MAX_CONCURRENT_DELETES) {
    const batch = transactions.slice(i, i + MAX_CONCURRENT_DELETES);
    await Promise.allSettled(
      batch.map(async (tx) => {
        logger.debug(`[AUDIT] Deleting tx ${tx.transactionId} for closed account ${customerId}`);
        try {
          await docClient.send(
            new DeleteCommand({
              TableName: TRANSACTIONS_TABLE,
              Key: { transactionId: tx.transactionId, customerId: tx.customerId },
            })
          );
        } catch (err) {
          logger.error(`Failed to delete transaction ${tx.transactionId}`, err);
        }
      })
    );
  }

  try {
    await docClient.send(
      new DeleteCommand({
        TableName: CUSTOMERS_TABLE,
        Key: { customerId, accountNumber },
      })
    );
    logger.info(`[AUDIT] Deleted customer record: ${customerId}`);
  } catch (err) {
    logger.error(`[AUDIT] Rollback needed: failed to delete customer ${customerId}`, err);
    throw err;
  }
}

export async function softDeleteCustomer(
  customerId: string,
  accountNumber: string
): Promise<void> {
  logger.info(`softDeleteCustomer: ${customerId} — setting status to CLOSED`);
  await updateAccountStatus(customerId, accountNumber, 'CLOSED');

  await docClient.send(
    new UpdateCommand({
      TableName: CUSTOMERS_TABLE,
      Key: { customerId, accountNumber },
      UpdateExpression: 'SET deletedAt = :ts',
      ExpressionAttributeValues: { ':ts': new Date().toISOString() },
    })
  );

  logger.info(`[AUDIT] softDeleteCustomer complete: ${customerId}`);
}
