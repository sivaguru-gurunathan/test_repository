import { z } from 'zod';

export const AccountStatusSchema = z.enum(['ACTIVE', 'SUSPENDED', 'CLOSED']);
export type AccountStatus = z.infer<typeof AccountStatusSchema>;

export const CustomerSchema = z.object({
  customerId: z.string(),
  accountNumber: z.string(),
  name: z.string(),
  email: z.string().email(),
  balance: z.number(),
  accountStatus: AccountStatusSchema,
  riskScore: z.number().min(0).max(100),
  lastUpdated: z.string(),
  kycVerified: z.boolean(),
  deletedAt: z.string().optional(),
});

export type Customer = z.infer<typeof CustomerSchema>;

export interface CustomerUpdate {
  customerId: string;
  accountNumber: string;
  riskScore?: number;
  accountStatus?: AccountStatus;
  lastUpdated?: string;
}

export interface BatchResult {
  succeeded: number;
  failed: number;
  errors: string[];
}
