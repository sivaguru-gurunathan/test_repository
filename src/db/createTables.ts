import {
  CreateTableCommand,
  DescribeTableCommand,
  ResourceInUseException,
} from '@aws-sdk/client-dynamodb';
import { rawClient } from './dynamoClient';
import { CUSTOMERS_TABLE, TRANSACTIONS_TABLE } from '../utils/constants';
import { logger } from '../utils/logger';

async function tableExists(tableName: string): Promise<boolean> {
  try {
    await rawClient.send(new DescribeTableCommand({ TableName: tableName }));
    return true;
  } catch {
    return false;
  }
}

async function createCustomersTable(): Promise<void> {
  if (await tableExists(CUSTOMERS_TABLE)) {
    logger.info(`Table ${CUSTOMERS_TABLE} already exists — skipping`);
    return;
  }
  try {
    await rawClient.send(
      new CreateTableCommand({
        TableName: CUSTOMERS_TABLE,
        AttributeDefinitions: [
          { AttributeName: 'customerId', AttributeType: 'S' },
          { AttributeName: 'accountNumber', AttributeType: 'S' },
        ],
        KeySchema: [
          { AttributeName: 'customerId', KeyType: 'HASH' },
          { AttributeName: 'accountNumber', KeyType: 'RANGE' },
        ],
        BillingMode: 'PAY_PER_REQUEST',
      })
    );
    logger.info(`Created table: ${CUSTOMERS_TABLE}`);
  } catch (err) {
    if (err instanceof ResourceInUseException) {
      logger.info(`Table ${CUSTOMERS_TABLE} already exists`);
    } else {
      throw err;
    }
  }
}

async function createTransactionsTable(): Promise<void> {
  if (await tableExists(TRANSACTIONS_TABLE)) {
    logger.info(`Table ${TRANSACTIONS_TABLE} already exists — skipping`);
    return;
  }
  try {
    await rawClient.send(
      new CreateTableCommand({
        TableName: TRANSACTIONS_TABLE,
        AttributeDefinitions: [
          { AttributeName: 'transactionId', AttributeType: 'S' },
          { AttributeName: 'customerId', AttributeType: 'S' },
          { AttributeName: 'timestamp', AttributeType: 'S' },
        ],
        KeySchema: [
          { AttributeName: 'transactionId', KeyType: 'HASH' },
          { AttributeName: 'customerId', KeyType: 'RANGE' },
        ],
        GlobalSecondaryIndexes: [
          {
            IndexName: 'CustomerTransactionsIndex',
            KeySchema: [
              { AttributeName: 'customerId', KeyType: 'HASH' },
              { AttributeName: 'timestamp', KeyType: 'RANGE' },
            ],
            Projection: { ProjectionType: 'ALL' },
          },
        ],
        BillingMode: 'PAY_PER_REQUEST',
      })
    );
    logger.info(`Created table: ${TRANSACTIONS_TABLE}`);
  } catch (err) {
    if (err instanceof ResourceInUseException) {
      logger.info(`Table ${TRANSACTIONS_TABLE} already exists`);
    } else {
      throw err;
    }
  }
}

async function main(): Promise<void> {
  logger.info('Creating DynamoDB tables...');
  await createCustomersTable();
  await createTransactionsTable();
  logger.info('Table setup complete.');
}

main().catch((err) => {
  logger.error('Failed to create tables', err);
  process.exit(1);
});
