import { z } from 'zod';
export const trainRcModelSchema = z.object({
  name: z.string().trim().min(1, 'Enter a version name.').max(80),
  recording_ids: z.array(z.string().uuid()).min(3, 'Select recordings from at least three sessions.').max(200).refine(v => new Set(v).size === v.length),
  approved: z.boolean().refine(v => v, 'Confirm the selected recordings for training.'),
});
export const activateRcModelSchema = z.object({ version_id: z.string().uuid().nullable(), base_revision: z.number().int().min(0), reviewed: z.literal(true) });
export type TrainRcModelValues = z.infer<typeof trainRcModelSchema>;
