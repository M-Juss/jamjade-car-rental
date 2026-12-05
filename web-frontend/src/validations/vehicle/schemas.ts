import { z } from "zod/v3";
import type { ChecklistDefinition } from "@/services/vehicle/configuration.service";
import { VEHICLE_ISSUE_TYPES, VEHICLE_PANEL_ORDER } from "@/modules/management/vehicles/inspection/types";

const REQUIRED_MESSAGE = "This field is required.";
const IMAGE_SIZE_LIMIT = 5 * 1024 * 1024;
const vehicleTextPattern = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .&'’()\/+\-]*$/u;
const colorPattern = /^[\p{L}\p{M}]+(?:[ /-][\p{L}\p{M}]+)*$/u;
const plateNumberPattern = /^[A-Z0-9][A-Z0-9 -]*$/;
const decimalTextPattern = /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/;

const requiredText = z.string().trim().min(1, REQUIRED_MESSAGE);

const vehicleFeatureTextSchema = requiredText.max(120, "Maximum 120 characters only.");

const positiveNumberText = requiredText.refine((value) => {
  if (!decimalTextPattern.test(value)) return false;
  const numberValue = Number(value);
  return Number.isFinite(numberValue) && numberValue > 0 && numberValue <= 9_999_999_999.99;
}, "Enter a price using digits and a decimal point only, with up to two decimal places.");

const positiveIntegerText = requiredText.regex(/^\d+$/, "Enter digits only.").refine((value) => {
  const numberValue = Number(value);
  return Number.isInteger(numberValue) && numberValue > 0;
}, "Enter a valid number.");

const nonNegativeIntegerText = requiredText.regex(/^\d+$/, "Enter digits only.").refine((value) => {
  const numberValue = Number(value);
  return Number.isInteger(numberValue) && numberValue >= 0;
}, "Enter a valid odometer reading.");

const vehicleImageSchema = z
  .custom<File>(
    (value) => typeof File !== "undefined" && value instanceof File,
    "Please upload a valid image.",
  )
  .refine((file) => file.type.startsWith("image/"), "Please upload a valid image.")
  .refine((file) => file.size <= IMAGE_SIZE_LIMIT, "Image must be 5MB or smaller.");

export const vehicleStatusSchema = z.enum(["available", "unavailable", "maintenance"]);

const vehicleDetailsSchema = z.object({
  vehicle_type: requiredText.max(40, "Maximum 40 characters only."),
  name: requiredText.max(160, "Maximum 160 characters only.").regex(vehicleTextPattern, "Use letters, numbers, spaces, or common vehicle-name punctuation."),
  brand: requiredText.max(80, "Maximum 80 characters only.").regex(vehicleTextPattern, "Enter a valid vehicle brand."),
  model: requiredText.max(120, "Maximum 120 characters only.").regex(vehicleTextPattern, "Use letters, numbers, spaces, or common model punctuation."),
  plate_number: requiredText.max(32, "Maximum 32 characters only.").regex(plateNumberPattern, "Use letters, numbers, spaces, or hyphens only."),
  description: requiredText.max(3000, "Maximum 3000 characters only."),
  price_per_day: positiveNumberText,
  seats: positiveIntegerText.refine(
    (value) => Number(value) <= 20,
    "Seats cannot exceed 20.",
  ),
  color: requiredText.max(80, "Maximum 80 characters only.").regex(colorPattern, "Use color words separated by spaces, hyphens, or slashes; do not enter numbers."),
  transmission: requiredText.max(40, "Maximum 40 characters only."),
  fuel_type: requiredText.max(40, "Maximum 40 characters only."),
  features: z.array(vehicleFeatureTextSchema)
    .min(1, "Select at least one feature.")
    .refine(
      (features) => features.every((feature) => feature.toLowerCase() !== "dashcam"),
      "Dashcam is no longer offered.",
    ),
});

export const vehicleBodyMarkerSchema = z.object({
  id: z.string().optional(),
  sequenceNumber: z.number().int().min(1),
  panel: z.enum(VEHICLE_PANEL_ORDER),
  xPosition: z.number().min(0).max(100),
  yPosition: z.number().min(0).max(100),
  issueType: z.enum(VEHICLE_ISSUE_TYPES),
  description: requiredText.max(1000, "Maximum 1000 characters only."),
});

export const vehicleConditionSchema = z.object({
  body_diagram: z.enum(["car", "van"]).optional(),
  odometer: nonNegativeIntegerText,
  fuel_level: z
    .number()
    .int()
    .min(0)
    .max(8)
    .nullable()
    .refine((value): boolean => value !== null, "Select the fuel level."),
  comments: z.string().trim().max(3000, "Maximum 3000 characters only."),
  checklist_definition: z.object({ exterior: z.record(z.string()), interior: z.record(z.string()), equipment: z.record(z.string()) }),
  checklist_version: z.string().regex(/^[a-f0-9]{64}$/, "Load the checklist before saving."),
  checklist: z.object({
    exterior: z.record(z.boolean().nullable().refine((value): boolean => value !== null, "Review this item.")),
    interior: z.record(z.boolean().nullable().refine((value): boolean => value !== null, "Review this item.")),
    equipment: z.record(z.boolean().nullable().refine((value): boolean => value !== null, "Review this item.")),
  }),
  markers: z.array(vehicleBodyMarkerSchema),
  signature_data: requiredText
    .max(1_400_000, "Signature is too large.")
    .regex(/^data:image\/png;base64,/, "Please provide a valid signature."),
}).superRefine((value, context) => {
  for (const category of ["exterior", "interior", "equipment"] as const) {
    const keys = Object.keys(value.checklist_definition[category]);
    const answers = Object.keys(value.checklist[category]);
    if (!keys.length || keys.length !== answers.length || keys.some((key) => !answers.includes(key))) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Load and review the complete checklist.", path: ["checklist"] });
    }
  }
});

export const VEHICLE_CONDITION_UPDATE_REASONS = [
  { value: "correction_reinspection", label: "Correction / Reinspection" },
  { value: "maintenance_completed", label: "Maintenance Completed" },
  { value: "repair_completed", label: "Repair Completed" },
  { value: "refueling_servicing", label: "Refueling / Servicing" },
  { value: "issue_discovered", label: "Issue Discovered" },
  { value: "company_use", label: "Company Use" },
  { value: "other", label: "Other" },
] as const;

const vehicleConditionUpdateReasonValues = VEHICLE_CONDITION_UPDATE_REASONS.map(
  ({ value }) => value,
);

export function createVehicleConditionUpdateSchema(currentOdometer: number) {
  return z.object({
    reason: requiredText.refine(
      (value) => vehicleConditionUpdateReasonValues.includes(
        value as (typeof vehicleConditionUpdateReasonValues)[number],
      ),
      "Select a valid update reason.",
    ),
    notes: z.string().trim().max(3000, "Maximum 3000 characters only."),
    condition: vehicleConditionSchema,
  }).superRefine((values, context) => {
    if (values.reason === "other" && !values.notes) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Notes are required when the reason is Other.",
        path: ["notes"],
      });
    }

    if (Number(values.condition.odometer) >= currentOdometer) return;

    if (values.reason !== "correction_reinspection") {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Use Correction / Reinspection to enter a lower odometer reading.",
        path: ["condition", "odometer"],
      });
    } else if (!values.notes) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Explain why the corrected odometer is lower than the current reading.",
        path: ["notes"],
      });
    }
  });
}

export const editVehicleFormSchema = vehicleDetailsSchema;

export const vehicleInformationSchema = vehicleDetailsSchema.extend({
  status: vehicleStatusSchema,
  images: z
    .array(vehicleImageSchema)
    .min(1, "Upload at least one image.")
    .max(5, "Upload no more than five images."),
});

export const vehicleFormSchema = vehicleInformationSchema.extend({
  initial_condition: vehicleConditionSchema,
});

export type VehicleFormValues = z.infer<typeof vehicleFormSchema>;
export type EditVehicleFormValues = z.infer<typeof editVehicleFormSchema>;
export type VehicleConditionFormValues = z.infer<typeof vehicleConditionSchema>;
export type VehicleConditionUpdateFormValues = z.infer<
  ReturnType<typeof createVehicleConditionUpdateSchema>
>;

export function createVehicleConditionDefaults(): VehicleConditionFormValues {
  return {
    odometer: "",
    fuel_level: null,
    comments: "",
    checklist_version: "",
    checklist_definition: { exterior: {}, interior: {}, equipment: {} },
    checklist: { exterior: {}, interior: {}, equipment: {} },
    markers: [],
    signature_data: "",
  };
}


export function applyChecklistTemplate(
  value: VehicleConditionFormValues,
  definition: ChecklistDefinition,
  version: string,
): VehicleConditionFormValues {
  const isNewInitial = !value.checklist_version && Object.values(value.checklist).every((items) => Object.keys(items).length === 0);
  return {
    ...value,
    checklist_definition: definition,
    checklist_version: version,
    signature_data: "",
    checklist: Object.fromEntries(Object.entries(definition).map(([category, items]) => [
      category, Object.fromEntries(Object.keys(items).map((key) => [
        key, isNewInitial ? false
          : value.checklist_definition[category as keyof typeof value.checklist_definition]?.[key] === items[key]
            ? value.checklist[category as keyof typeof value.checklist]?.[key] ?? null
            : null,
      ])),
    ])) as VehicleConditionFormValues["checklist"],
  };
}
