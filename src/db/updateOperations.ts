import {
  UpdateCommand,
  TransactWriteCommand,
} from '@aws-sdk/lib-dynamodb';
import { docClient } from './dynamoClient';
import { CUSTOMERS_TABLE, TRANSACTIONS_TABLE } from '../utils/constants';
import { logger } from '../utils/logger';
import { AccountStatus, CustomerUpdate, BatchResult } from '../models/Customer';

export async function updateCustomerRiskScore(
  customerId: string,
  accountNumber: string,
  riskScore: number,
  lastUpdated: string
): Promise<void> {
  logger.debug(`updateCustomerRiskScore: ${customerId} → ${riskScore}`);

  await docClient.send(
    new UpdateCommand({
      TableName: CUSTOMERS_TABLE,
      Key: { customerId, accountNumber },
      UpdateExpression: 'SET riskScore = :score, lastUpdated = :ts',
      ConditionExpression: 'attribute_exists(customerId)',
      ExpressionAttributeValues: {
        ':score': riskScore,
        ':ts': lastUpdated,
      },
      ReturnValues: 'ALL_NEW',
    })
  );
}

export async function updateAccountStatus(
  customerId: string,
  accountNumber: string,
  status: AccountStatus
): Promise<void> {
  logger.info(`updateAccountStatus: ${customerId} → ${status}`);

  await docClient.send(
    new UpdateCommand({
      TableName: CUSTOMERS_TABLE,
      Key: { customerId, accountNumber },
      UpdateExpression: 'SET accountStatus = :status, lastUpdated = :ts',
      ConditionExpression: 'attribute_exists(customerId)',
      ExpressionAttributeValues: {
        ':status': status,
        ':ts': new Date().toISOString(),
      },
      ReturnValues: 'ALL_NEW',
    })
  );
}

export async function flagTransaction(
  transactionId: string,
  customerId: string,
  flagReason: string
): Promise<void> {
  logger.info(`flagTransaction: ${transactionId} — reason: ${flagReason}`);

  await docClient.send(
    new UpdateCommand({
      TableName: TRANSACTIONS_TABLE,
      Key: { transactionId, customerId },
      UpdateExpression: 'SET #s = :flagged, flagReason = :reason',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: {
        ':flagged': 'FLAGGED',
        ':reason': flagReason,
      },
      ReturnValues: 'ALL_NEW',
    })
  );
}

export async function batchUpdateCustomers(
  updates: CustomerUpdate[]
): Promise<BatchResult> {
  const result: BatchResult = { succeeded: 0, failed: 0, errors: [] };

  const chunks: CustomerUpdate[][] = [];
  for (let i = 0; i < updates.length; i += 25) {
    chunks.push(updates.slice(i, i + 25));
  }

  for (const chunk of chunks) {
    try {
      await docClient.send(
        new TransactWriteCommand({
          TransactItems: chunk.map((u) => ({
            Update: {
              TableName: CUSTOMERS_TABLE,
              Key: { customerId: u.customerId, accountNumber: u.accountNumber },
              UpdateExpression: buildUpdateExpression(u),
              ConditionExpression: 'attribute_exists(customerId)',
              ExpressionAttributeValues: buildExpressionValues(u),
            },
          })),
        })
      );
      result.succeeded += chunk.length;
    } catch (err) {
      result.failed += chunk.length;
      result.errors.push(err instanceof Error ? err.message : String(err));
      logger.error('batchUpdateCustomers chunk failed', err);
    }
  }

  return result;
}

function buildUpdateExpression(u: CustomerUpdate): string {
  const parts: string[] = [];
  if (u.riskScore !== undefined) parts.push('riskScore = :score');
  if (u.accountStatus !== undefined) parts.push('accountStatus = :status');
  parts.push('lastUpdated = :ts');
  return `SET ${parts.join(', ')}`;
}

function buildExpressionValues(u: CustomerUpdate): Record<string, unknown> {
  const vals: Record<string, unknown> = {
    ':ts': u.lastUpdated ?? new Date().toISOString(),
  };
  if (u.riskScore !== undefined) vals[':score'] = u.riskScore;
  if (u.accountStatus !== undefined) vals[':status'] = u.accountStatus;
  return vals;
}
