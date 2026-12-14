export type TestVehicle = 'rc_pilot' | 'motorcycle' | `vehicle_type:${string}`;
export type ResearchVehicleChoice = { id: TestVehicle; label: string };
export const TEST_VEHICLES: ResearchVehicleChoice[] = [{ id: 'rc_pilot', label: 'RC' }];

export const VEHICLE_PREVIEW_STEPS = ['road', 'session', 'mount', 'review'] as const;
export type VehiclePreviewStep = typeof VEHICLE_PREVIEW_STEPS[number];

// Motorcycle collection is separately capability-gated by the iPhone native adapter.
// Configured vehicle-type previews still never become recorder configuration.
export function canRecordTestVehicle(vehicle: unknown): vehicle is 'rc_pilot' | 'motorcycle' {
  return vehicle === 'rc_pilot' || vehicle === 'motorcycle';
}

export function previousVehiclePreviewStep(step: VehiclePreviewStep): VehiclePreviewStep | null {
  const index = VEHICLE_PREVIEW_STEPS.indexOf(step);
  return index > 0 ? VEHICLE_PREVIEW_STEPS[index - 1] : null;
}
