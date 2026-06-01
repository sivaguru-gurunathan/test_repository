import { z } from 'zod';

export const TransactionTypeSchema = z.enum(['DEBIT', 'CREDIT', 'TRANSFER']);
export type TransactionType = z.infer<typeof TransactionTypeSchema>;

export const TransactionStatusSchema = z.enum([
  'PENDING',
  'COMPLETED',
  'FLAGGED',
  'REJECTED',
]);
export type TransactionStatus = z.infer<typeof TransactionStatusSchema>;

export const TransactionSchema = z.object({
  transactionId: z.string(),
  customerId: z.string(),
  amount: z.number(),
  currency: z.string(),
  type: TransactionTypeSchema,
  status: TransactionStatusSchema,
  timestamp: z.string(),
  merchantId: z.string(),
  flagReason: z.string().optional(),
});

export type Transaction = z.infer<typeof TransactionSchema>;
