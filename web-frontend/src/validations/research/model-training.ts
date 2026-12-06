import { z } from 'zod';
export const trainRcModelSchema = z.object({
  name: z.string().trim().min(1, 'Enter a version name.').max(80),
  base_model_id: z.string().refine(v => v === 'baseline' || v === 'new' || z.string().uuid().safeParse(v).success, 'Select a saved model.'),
  recording_ids: z.array(z.string().uuid()).min(1, 'Select at least one additional recording.').max(200).refine(v => new Set(v).size === v.length),
  approved: z.boolean().refine(v => v, 'Confirm the selected recordings for training.'),
}).superRefine((values, ctx) => { if (values.base_model_id === 'new' && values.recording_ids.length < 3) ctx.addIssue({ code: 'custom', path: ['recording_ids'], message: 'Select recordings from at least three sessions.' }); });
export const activateRcModelSchema = z.object({ version_id: z.string().uuid().nullable(), base_revision: z.number().int().min(0), reviewed: z.literal(true) });
export type TrainRcModelValues = z.infer<typeof trainRcModelSchema>;
