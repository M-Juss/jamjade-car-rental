import { z } from "zod/v3";

export const receiveCashPaymentSchema = z.object({
  amount: z.string().regex(/^\d+(?:\.\d{1,2})?$/, "Enter an amount with up to two decimal places.")
    .refine((value) => Number(value) >= 0.01 && Number(value) <= 9999999999.99, "Enter a valid amount."),
  notes: z.string().refine((value) => Array.from(value).length <= 1000, "Use 1,000 characters or fewer."),
});
export type ReceiveCashPaymentValues = z.infer<typeof receiveCashPaymentSchema>;
