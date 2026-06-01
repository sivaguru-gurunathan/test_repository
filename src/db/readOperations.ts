import {
  GetCommand,
  ScanCommand,
  QueryCommand,
  ScanCommandInput,
} from '@aws-sdk/lib-dynamodb';
import { docClient } from './dynamoClient';
import {
  CUSTOMERS_TABLE,
  TRANSACTIONS_TABLE,
  CUSTOMER_TRANSACTIONS_INDEX,
} from '../utils/constants';
import { logger } from '../utils/logger';
import { Customer, CustomerSchema } from '../models/Customer';
import { Transaction, TransactionSchema } from '../models/Transaction';

export async function getCustomerById(customerId: string): Promise<Customer | null> {
  logger.debug(`getCustomerById: ${customerId}`);

  const result = await docClient.send(
    new ScanCommand({
      TableName: CUSTOMERS_TABLE,
      FilterExpression: 'customerId = :cid',
      ExpressionAttributeValues: { ':cid': customerId },
      Limit: 1,
    })
  );

  const item = result.Items?.[0];
  if (!item) return null;

  return CustomerSchema.parse(item);
}

export async function getCustomerByKey(
  customerId: string,
  accountNumber: string
): Promise<Customer | null> {
  logger.debug(`getCustomerByKey: ${customerId}/${accountNumber}`);

  const result = await docClient.send(
    new GetCommand({
      TableName: CUSTOMERS_TABLE,
      Key: { customerId, accountNumber },
    })
  );

  if (!result.Item) return null;
  return CustomerSchema.parse(result.Item);
}

export async function getAllCustomers(): Promise<Customer[]> {
  logger.debug('getAllCustomers: scanning table');
  const customers: Customer[] = [];
  let lastEvaluatedKey: Record<string, unknown> | undefined;

  do {
    const params: ScanCommandInput = {
      TableName: CUSTOMERS_TABLE,
      ...(lastEvaluatedKey ? { ExclusiveStartKey: lastEvaluatedKey } : {}),
    };

    const result = await docClient.send(new ScanCommand(params));
    (result.Items ?? []).forEach((item) => {
      customers.push(CustomerSchema.parse(item));
    });
    lastEvaluatedKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
  } while (lastEvaluatedKey);

  logger.debug(`getAllCustomers: found ${customers.length} customers`);
  return customers;
}

export async function getTransactionsByCustomer(
  customerId: string,
  limit?: number
): Promise<Transaction[]> {
  logger.debug(`getTransactionsByCustomer: ${customerId}, limit=${limit}`);

  const result = await docClient.send(
    new QueryCommand({
      TableName: TRANSACTIONS_TABLE,
      IndexName: CUSTOMER_TRANSACTIONS_INDEX,
      KeyConditionExpression: 'customerId = :cid',
      ExpressionAttributeValues: { ':cid': customerId },
      ScanIndexForward: false,
      ...(limit ? { Limit: limit } : {}),
    })
  );

  return (result.Items ?? []).map((item) => TransactionSchema.parse(item));
}

export async function getFlaggedTransactions(): Promise<Transaction[]> {
  logger.debug('getFlaggedTransactions: scanning for FLAGGED status');
  const transactions: Transaction[] = [];
  let lastEvaluatedKey: Record<string, unknown> | undefined;

  do {
    const params: ScanCommandInput = {
      TableName: TRANSACTIONS_TABLE,
      FilterExpression: '#s = :flagged',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: { ':flagged': 'FLAGGED' },
      ...(lastEvaluatedKey ? { ExclusiveStartKey: lastEvaluatedKey } : {}),
    };

    const result = await docClient.send(new ScanCommand(params));
    (result.Items ?? []).forEach((item) => {
      transactions.push(TransactionSchema.parse(item));
    });
    lastEvaluatedKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
  } while (lastEvaluatedKey);

  logger.debug(`getFlaggedTransactions: found ${transactions.length}`);
  return transactions;
}

export async function getHighRiskCustomers(threshold: number): Promise<Customer[]> {
  logger.debug(`getHighRiskCustomers: threshold=${threshold}`);
  const customers: Customer[] = [];
  let lastEvaluatedKey: Record<string, unknown> | undefined;

  do {
    const params: ScanCommandInput = {
      TableName: CUSTOMERS_TABLE,
      FilterExpression: 'riskScore >= :threshold',
      ExpressionAttributeValues: { ':threshold': threshold },
      ...(lastEvaluatedKey ? { ExclusiveStartKey: lastEvaluatedKey } : {}),
    };

    const result = await docClient.send(new ScanCommand(params));
    (result.Items ?? []).forEach((item) => {
      customers.push(CustomerSchema.parse(item));
    });
    lastEvaluatedKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
  } while (lastEvaluatedKey);

  logger.debug(`getHighRiskCustomers: found ${customers.length}`);
  return customers;
}

export async function getTransactionsOlderThan(cutoffDate: string): Promise<Transaction[]> {
  logger.debug(`getTransactionsOlderThan: ${cutoffDate}`);
  const transactions: Transaction[] = [];
  let lastEvaluatedKey: Record<string, unknown> | undefined;

  do {
    const params: ScanCommandInput = {
      TableName: TRANSACTIONS_TABLE,
      FilterExpression: '#ts < :cutoff AND #s = :rejected',
      ExpressionAttributeNames: { '#ts': 'timestamp', '#s': 'status' },
      ExpressionAttributeValues: { ':cutoff': cutoffDate, ':rejected': 'REJECTED' },
      ...(lastEvaluatedKey ? { ExclusiveStartKey: lastEvaluatedKey } : {}),
    };

    const result = await docClient.send(new ScanCommand(params));
    (result.Items ?? []).forEach((item) => {
      transactions.push(TransactionSchema.parse(item));
    });
    lastEvaluatedKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
  } while (lastEvaluatedKey);

  return transactions;
}
