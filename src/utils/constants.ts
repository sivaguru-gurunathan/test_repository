import dotenv from 'dotenv';
dotenv.config();

export const CUSTOMERS_TABLE = process.env.CUSTOMERS_TABLE ?? 'BankingCustomers';
export const TRANSACTIONS_TABLE = process.env.TRANSACTIONS_TABLE ?? 'BankingTransactions';
export const CUSTOMER_TRANSACTIONS_INDEX = 'CustomerTransactionsIndex';

export const FRAUD_THRESHOLD_AMOUNT = Number(process.env.FRAUD_THRESHOLD_AMOUNT ?? 10000);
export const HIGH_RISK_SCORE_THRESHOLD = Number(process.env.HIGH_RISK_SCORE_THRESHOLD ?? 70);
export const STALE_TX_DAYS = Number(process.env.STALE_TX_DAYS ?? 90);

export const VELOCITY_WINDOW_HOURS = 1;
export const VELOCITY_MAX_TRANSACTIONS = 5;
export const CURRENCY_ANOMALY_THRESHOLD = 3;

export const MAX_BATCH_WRITE = 25;
export const MAX_CONCURRENT_DELETES = 10;
