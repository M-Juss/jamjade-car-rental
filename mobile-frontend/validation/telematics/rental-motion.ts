import { z } from 'zod';
export const rentalMotionConsentSchema = z.object({
  client_session_id: z.string().uuid(),
  consent_version: z.enum(['rental-rc-motion-v1', 'rental-rc-motion-ios-v1']),
  consent: z.literal(true),
  same_mount_confirmed: z.literal(true),
});
export type RentalMotionConsent = z.infer<typeof rentalMotionConsentSchema>;
export const stopRentalMotionSchema = z.object({ reason: z.literal('interrupted').optional() });
