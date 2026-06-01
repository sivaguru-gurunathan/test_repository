import { Customer } from '../models/Customer';
import { Transaction } from '../models/Transaction';
import { getTransactionsByCustomer } from '../db/readOperations';
import { logger } from '../utils/logger';

export interface CustomerContext {
  customer: Customer;
  recentTransactions: Transaction[];
  kycStatus: 'verified' | 'unverified';
  accountAgeDays: number;
  riskHistory: {
    previousRiskScore: number;
    currentAccountStatus: string;
  };
}

export async function buildCustomerContext(customer: Customer): Promise<CustomerContext> {
  logger.debug(`buildCustomerContext: ${customer.customerId}`);

  const recentTransactions = await getTransactionsByCustomer(customer.customerId, 30);

  const createdDate = new Date(customer.lastUpdated);
  const accountAgeDays = Math.floor(
    (Date.now() - createdDate.getTime()) / (1000 * 60 * 60 * 24)
  );

  return {
    customer,
    recentTransactions,
    kycStatus: customer.kycVerified ? 'verified' : 'unverified',
    accountAgeDays,
    riskHistory: {
      previousRiskScore: customer.riskScore,
      currentAccountStatus: customer.accountStatus,
    },
  };
}
