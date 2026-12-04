import { z } from 'zod';

export const abandonPayPalOrderSchema = z.object({
  cancel_unpaid_booking: z.union([z.boolean(), z.literal(0), z.literal(1), z.literal('0'), z.literal('1')]).optional(),
});
