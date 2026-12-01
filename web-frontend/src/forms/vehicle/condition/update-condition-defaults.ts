import type { VehicleInspectionRecord } from "@/services/vehicle";
import type { VehicleBodyDiagram } from "@/modules/management/vehicles/inspection/body-diagram";
import {
  createVehicleConditionDefaults,
  type VehicleConditionFormValues,
} from "@/validations/vehicle/schemas";

export function conditionFromSnapshot(
  inspection: VehicleInspectionRecord,
  bodyDiagram: VehicleBodyDiagram,
): VehicleConditionFormValues {
  const empty = createVehicleConditionDefaults();
  const categories = Object.keys(empty.checklist) as (keyof typeof empty.checklist)[];
  return {
    ...empty,
    body_diagram: bodyDiagram,
    odometer: String(inspection.odometer),
    fuel_level: inspection.fuelLevel,
    comments: inspection.comments ?? "",
    checklist_definition: Object.fromEntries(categories.map((category) => [
      category, Object.fromEntries((inspection.checklist?.[category] ?? []).map((item) => [item.key, item.label])),
    ])) as VehicleConditionFormValues["checklist_definition"],
    checklist: Object.fromEntries(categories.map((category) => [
      category, Object.fromEntries((inspection.checklist?.[category] ?? []).map((item) => [item.key, item.value])),
    ])) as VehicleConditionFormValues["checklist"],
    // Coordinates belong to their original artwork; changed bodies require a fresh review.
    markers: inspection.bodyDiagram === bodyDiagram
      ? (inspection.markers ?? []).map((marker) => ({ ...marker }))
      : [],
  };
}
