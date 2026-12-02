import { z } from 'zod';

// File type/size are checked by the existing image picker and authoritatively by Laravel.
export const licenseOcrRequestSchema = z.object({
  document: z.string().min(1, 'Choose a front image first.').refine(
    (uri) => !/^https?:\/\//i.test(uri), 'Choose a new front image first.',
  ),
  privacy_notice_version: z.literal('document-privacy-v1'),
  ocr_consent: z.literal(true),
});

export const licenseOcrFieldsSchema = z.object({
  document_number: z.string().nullable(),
  expires_at: z.string().nullable(),
  full_name: z.string().nullable(),
  address: z.string().nullable(),
  dl_codes: z.string().nullable().optional(),
});

export const completeLicenseOcrFieldsSchema = z.object({
  document_number: z.string().trim().min(1),
  expires_at: z.string().trim().min(1),
  full_name: z.string().trim().min(1),
  address: z.string().trim().min(1),
  dl_codes: z.string().nullable().optional(),
});

export const licenseOcrResponseSchema = z.object({ fields: completeLicenseOcrFieldsSchema });
export type LicenseOcrFields = z.infer<typeof licenseOcrFieldsSchema>;
