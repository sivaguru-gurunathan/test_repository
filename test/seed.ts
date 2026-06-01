import { PutCommand, BatchWriteCommand } from '@aws-sdk/lib-dynamodb';
import { docClient } from '../src/db/dynamoClient';
import { CUSTOMERS_TABLE, TRANSACTIONS_TABLE } from '../src/utils/constants';
import { logger } from '../src/utils/logger';
import { Customer } from '../src/models/Customer';
import { Transaction } from '../src/models/Transaction';

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();
}

function hoursAgo(n: number): string {
  return new Date(Date.now() - n * 60 * 60 * 1000).toISOString();
}

const CUSTOMERS: Customer[] = [
  {
    customerId: 'C001',
    accountNumber: 'ACC-001',
    name: 'Alice Greenfield',
    email: 'alice@example.com',
    balance: 45000,
    accountStatus: 'ACTIVE',
    riskScore: 10,
    lastUpdated: daysAgo(120),
    kycVerified: true,
  },
  {
    customerId: 'C002',
    accountNumber: 'ACC-002',
    name: 'Bob Harrington',
    email: 'bob@example.com',
    balance: 12000,
    accountStatus: 'ACTIVE',
    riskScore: 45,
    lastUpdated: daysAgo(90),
    kycVerified: true,
  },
  {
    customerId: 'C003',
    accountNumber: 'ACC-003',
    name: 'Carol Vance',
    email: 'carol@example.com',
    balance: 3200,
    accountStatus: 'ACTIVE',
    riskScore: 20,
    lastUpdated: daysAgo(60),
    kycVerified: false,
  },
  {
    customerId: 'C004',
    accountNumber: 'ACC-004',
    name: 'David Kim',
    email: 'david@example.com',
    balance: 88000,
    accountStatus: 'ACTIVE',
    riskScore: 55,
    lastUpdated: daysAgo(200),
    kycVerified: true,
  },
  {
    customerId: 'C005',
    accountNumber: 'ACC-005',
    name: 'Eve Marlowe',
    email: 'eve@example.com',
    balance: 5000,
    accountStatus: 'ACTIVE',
    riskScore: 15,
    lastUpdated: daysAgo(30),
    kycVerified: true,
  },
];

function generateTransactions(
  customerId: string,
  overrides: Partial<Transaction>[] = []
): Transaction[] {
  const base: Transaction[] = Array.from({ length: 20 }, (_, i) => ({
    transactionId: `TX-${customerId}-${String(i + 1).padStart(3, '0')}`,
    customerId,
    amount: Math.round(Math.random() * 2000 + 100),
    currency: 'USD',
    type: i % 3 === 0 ? 'CREDIT' : 'DEBIT',
    status: 'COMPLETED',
    timestamp: daysAgo(Math.floor(Math.random() * 25) + 1),
    merchantId: `MER-${String(Math.floor(Math.random() * 20) + 1).padStart(3, '0')}`,
  }));

  return [...base, ...overrides.map((o, i) => ({
    transactionId: `TX-${customerId}-OVR-${i}`,
    customerId,
    amount: 500,
    currency: 'USD',
    type: 'DEBIT' as const,
    status: 'COMPLETED' as const,
    timestamp: daysAgo(5),
    merchantId: 'MER-OVR',
    ...o,
  }))];
}

// C002: medium-risk — velocity breach (6 transactions within 30 min)
const C002_FRAUD_TXS: Partial<Transaction>[] = Array.from({ length: 6 }, (_, i) => ({
  transactionId: `TX-C002-VEL-${i}`,
  amount: 800,
  status: 'COMPLETED' as const,
  timestamp: hoursAgo(0.5 - i * 0.04),
}));

// C004: high-risk — large tx + multi-currency + velocity
const C004_FRAUD_TXS: Partial<Transaction>[] = [
  { transactionId: 'TX-C004-LARGE', amount: 15000, currency: 'USD', status: 'COMPLETED' },
  { transactionId: 'TX-C004-EUR', amount: 9000, currency: 'EUR', status: 'COMPLETED' },
  { transactionId: 'TX-C004-GBP', amount: 7500, currency: 'GBP', status: 'COMPLETED' },
  { transactionId: 'TX-C004-JPY', amount: 6000, currency: 'JPY', status: 'COMPLETED' },
  ...Array.from({ length: 6 }, (_, i) => ({
    transactionId: `TX-C004-VEL-${i}`,
    amount: 1200,
    currency: 'USD',
    status: 'COMPLETED' as const,
    timestamp: hoursAgo(0.4 - i * 0.05),
  })),
];

// Stale REJECTED transactions (> 90 days old) for C001 and C003
const STALE_TXS: Transaction[] = [
  ...Array.from({ length: 7 }, (_, i) => ({
    transactionId: `TX-STALE-C001-${i}`,
    customerId: 'C001',
    amount: 200,
    currency: 'USD',
    type: 'DEBIT' as const,
    status: 'REJECTED' as const,
    timestamp: daysAgo(95 + i),
    merchantId: 'MER-STALE',
  })),
  ...Array.from({ length: 7 }, (_, i) => ({
    transactionId: `TX-STALE-C003-${i}`,
    customerId: 'C003',
    amount: 150,
    currency: 'USD',
    type: 'CREDIT' as const,
    status: 'REJECTED' as const,
    timestamp: daysAgo(100 + i),
    merchantId: 'MER-STALE',
  })),
];

const ALL_TRANSACTIONS: Transaction[] = [
  ...generateTransactions('C001'),
  ...generateTransactions('C002', C002_FRAUD_TXS),
  ...generateTransactions('C003'),
  ...generateTransactions('C004', C004_FRAUD_TXS),
  ...generateTransactions('C005'),
  ...STALE_TXS,
];

async function seedCustomers(): Promise<void> {
  for (const customer of CUSTOMERS) {
    await docClient.send(
      new PutCommand({ TableName: CUSTOMERS_TABLE, Item: customer })
    );
  }
  logger.info(`Inserted ${CUSTOMERS.length} customers`);
}

async function seedTransactions(): Promise<void> {
  const BATCH_SIZE = 25;
  let inserted = 0;

  for (let i = 0; i < ALL_TRANSACTIONS.length; i += BATCH_SIZE) {
    const chunk = ALL_TRANSACTIONS.slice(i, i + BATCH_SIZE);
    await docClient.send(
      new BatchWriteCommand({
        RequestItems: {
          [TRANSACTIONS_TABLE]: chunk.map((tx) => ({ PutRequest: { Item: tx } })),
        },
      })
    );
    inserted += chunk.length;
  }

  logger.info(`Inserted ${inserted} transactions`);
}

export async function seed(): Promise<void> {
  await seedCustomers();
  await seedTransactions();
}

if (require.main === module) {
  seed().catch((err) => {
    logger.error('Seed failed', err);
    process.exit(1);
  });
}
