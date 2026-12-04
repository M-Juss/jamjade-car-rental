import { z } from 'zod';

import type { CustomerDocumentId } from '@/types/customer';
import { isValidDriverLicenseNumber } from '@/lib/customer/driver-license';
import {
  isValidPhoneNumber,
  personNameSchema,
  phoneSchema,
  requiredString,
} from '@/validation/shared';
import {
  BOOKING_AGE_REQUIREMENT_MESSAGE,
  calculateAge,
  isBookingAgeEligible,
  isFutureDate,
} from '@/utils/calculateAge';

function phoneNumbersMatch(first: string, second: string) {
  const firstDigits = first.replace(/\D/g, '');

  return firstDigits.length > 0 && firstDigits === second.replace(/\D/g, '');
}

export const createBasicInfoSchema = (emergencyContactNumber: string) => z.object({
  address: z.string().max(
    1000,
    'Address must be 1000 characters or fewer.',
  ),
  addressDetails: z
    .object({
      addressLine: requiredString('House or street address is required.').max(
        255,
        'House or street address must be 255 characters or fewer.',
      ),
      barangayCode: requiredString('Barangay is required.'),
      cityMunicipalityCode: requiredString('City or municipality is required.'),
      countryCode: z.string().refine((value) => value === 'PH', {
        message: 'Country is required.',
      }),
      formattedAddress: requiredString('Complete address is required.').max(
        1000,
        'Address must be 1000 characters or fewer.',
      ),
      postalCode: requiredString('Postal code is required.').regex(/^\d{4}$/, {
        message: 'Enter a 4-digit postal code.',
      }),
      provinceCode: z.string().nullable(),
      regionCode: requiredString('Region is required.'),
    })
    .superRefine((address, context) => {
      if (!address.provinceCode && address.regionCode !== '1300000000') {
        context.addIssue({
          code: 'custom',
          message: 'Province is required.',
          path: ['provinceCode'],
        });
      }
  }),
  birthdate: z
    .string()
    .min(1, { message: 'Birthdate is required.' })
    .refine((value) => !isFutureDate(value), {
      message: 'Birthdate cannot be in the future.',
    })
    .refine(
      (value) => {
        const age = calculateAge(value);

        return age !== null && age >= 0;
      },
      {
        message: 'Choose a valid birthdate.',
      },
    )
    .refine((value) => isBookingAgeEligible(value), {
      message: BOOKING_AGE_REQUIREMENT_MESSAGE,
    }),
  contactNumber: phoneSchema.refine(
    (value) => !phoneNumbersMatch(value, emergencyContactNumber),
    { message: 'Your phone number must be different from your emergency contact number.' },
  ),
  firstName: personNameSchema('First name').max(
    100,
    'First name must be 100 characters or fewer.',
  ),
  lastName: personNameSchema('Last name').max(
    100,
    'Last name must be 100 characters or fewer.',
  ),
  profilePicture: z.string(),
});

export const createEmergencyContactSchema = (customerPhoneNumber: string) => z
  .object({
    contactNumber: z.string(),
    name: z.string(),
    relationship: z.enum([
      'Parent',
      'Sibling',
      'Spouse',
      'Guardian',
      'Friend',
      'Other',
      '',
    ]),
  })
  .superRefine((contact, context) => {
    if (!contact.name.trim()) {
      context.addIssue({
        code: 'custom',
        message: 'Emergency contact name is required.',
        path: ['name'],
      });
    } else if (!/^[\p{L} ]+$/u.test(contact.name)) {
      context.addIssue({
        code: 'custom',
        message: 'Emergency contact name may only contain letters and spaces.',
        path: ['name'],
      });
    } else if (contact.name.length > 100) {
      context.addIssue({
        code: 'custom',
        message: 'Emergency contact name must be 100 characters or fewer.',
        path: ['name'],
      });
    }

    if (!contact.contactNumber.trim()) {
      context.addIssue({
        code: 'custom',
        message: 'Emergency contact number is required.',
        path: ['contactNumber'],
      });
    } else if (!isValidPhoneNumber(contact.contactNumber)) {
      context.addIssue({
        code: 'custom',
        message: 'Enter an 11-digit mobile number starting with 09.',
        path: ['contactNumber'],
      });
    } else if (phoneNumbersMatch(contact.contactNumber, customerPhoneNumber)) {
      context.addIssue({
        code: 'custom',
        message: 'Emergency contact number must be different from your phone number.',
        path: ['contactNumber'],
      });
    }

    if (!contact.relationship) {
      context.addIssue({
        code: 'custom',
        message: 'Select a relationship.',
        path: ['relationship'],
      });
    }
  });

export const documentVerificationSchema = z
  .object({
    driverLicenseFullName: requiredString('Name is required.').refine(value => Array.from(value).length <= 200, 'Use at most 200 characters.'),
    driverLicenseAddress: requiredString('Address is required.').refine(value => Array.from(value).length <= 500, 'Use at most 500 characters.'),
    driverLicenseDlCodes: requiredString('DL Codes are required.').refine(value => Array.from(value).length <= 100, 'Use at most 100 characters.'),
    driverLicenseBack: requiredString(
      "Upload the driver's license back image.",
    ),
    driverLicenseExpirationDate: z
      .string()
      .min(1, { message: "Driver's license expiration date is required." })
      .refine(isFutureDate, {
        message: 'Expiration date must be in the future.',
      }),
    driverLicenseFront: requiredString(
      "Upload the driver's license front image.",
    ),
    driverLicenseNumber: requiredString(
      "Driver's license number is required.",
    ).refine(isValidDriverLicenseNumber, {
      message: 'Use only letters and digits, up to 11 characters, formatted like N03-12-123456.',
    }),
    proofOfAddressBack: z.string(),
    proofOfAddress: requiredString(
      'Upload proof of address.',
    ),
  });

const customerDocumentUploadsSchema = z.object({
  driverLicenseFullName: z.string(),
  driverLicenseAddress: z.string(),
  driverLicenseDlCodes: z.string().trim().nullish(),
  driverLicenseBack: z.string(),
  driverLicenseExpirationDate: z.string(),
  driverLicenseFront: z.string(),
  driverLicenseNumber: z.string(),
  proofOfAddressBack: z.string(),
  proofOfAddress: z.string(),
});

export function getCustomerDocumentSchema(documentId: CustomerDocumentId) {
  return customerDocumentUploadsSchema.superRefine((form, context) => {
    if (documentId === 'driver-license') {
      if (!form.driverLicenseDlCodes?.trim()) {
        context.addIssue({ code: 'custom', message: 'DL Codes are required.', path: ['driverLicenseDlCodes'] });
      }
      if (Array.from(form.driverLicenseDlCodes ?? '').length > 100) {
        context.addIssue({ code: 'custom', message: 'Use at most 100 characters.', path: ['driverLicenseDlCodes'] });
      }
      for (const [key, label, max] of [
        ['driverLicenseFullName', 'Name', 200],
        ['driverLicenseAddress', 'Address', 500],
      ] as const) {
        if (!form[key].trim() || Array.from(form[key].trim()).length > max) {
          context.addIssue({ code: 'custom', message: !form[key].trim() ? `${label} is required.` : `Use at most ${max} characters.`, path: [key] });
        }
      }
      if (!form.driverLicenseNumber.trim()) {
        context.addIssue({
          code: 'custom',
          message: "Driver's license number is required.",
          path: ['driverLicenseNumber'],
        });
      } else if (!isValidDriverLicenseNumber(form.driverLicenseNumber)) {
        context.addIssue({
          code: 'custom',
          message: 'Use only letters and digits, up to 11 characters, formatted like N03-12-123456.',
          path: ['driverLicenseNumber'],
        });
      }

      if (!form.driverLicenseExpirationDate) {
        context.addIssue({
          code: 'custom',
          message: "Driver's license expiration date is required.",
          path: ['driverLicenseExpirationDate'],
        });
      } else if (!isFutureDate(form.driverLicenseExpirationDate)) {
        context.addIssue({
          code: 'custom',
          message: 'Expiration date must be in the future.',
          path: ['driverLicenseExpirationDate'],
        });
      }

      if (!form.driverLicenseFront.trim()) {
        context.addIssue({
          code: 'custom',
          message: "Upload the driver's license front image.",
          path: ['driverLicenseFront'],
        });
      }

      if (!form.driverLicenseBack.trim()) {
        context.addIssue({
          code: 'custom',
          message: "Upload the driver's license back image.",
          path: ['driverLicenseBack'],
        });
      }
    }

    if (documentId === 'proof-of-address' && !form.proofOfAddress.trim()) {
      context.addIssue({
        code: 'custom',
        message: 'Upload proof of address.',
        path: ['proofOfAddress'],
      });
    }
  });
}
