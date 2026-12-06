import { z } from 'zod';

export const walletMutationSchema = z.object({
  amountVnd: z.coerce
    .number()
    .int('wallet.amountInvalid')
    .min(10_000, 'wallet.amountInvalid')
    .max(500_000_000, 'wallet.amountInvalid'),
});

export type WalletMutationFormValues = z.infer<typeof walletMutationSchema>;
