export type TestVehicle = 'rc_pilot' | `vehicle_type:${string}`;
export type ResearchVehicleChoice = { id: TestVehicle; label: string };
export const TEST_VEHICLES: ResearchVehicleChoice[] = [{ id: 'rc_pilot', label: 'RC' }];

export const VEHICLE_PREVIEW_STEPS = ['road', 'session', 'mount', 'review'] as const;
export type VehiclePreviewStep = typeof VEHICLE_PREVIEW_STEPS[number];

// The native collection contract remains RC-only. Preview choices never become
// recorder configuration or an implied supported real-vehicle profile.
export function canRecordTestVehicle(vehicle: unknown): vehicle is 'rc_pilot' {
  return vehicle === 'rc_pilot';
}

export function previousVehiclePreviewStep(step: VehiclePreviewStep): VehiclePreviewStep | null {
  const index = VEHICLE_PREVIEW_STEPS.indexOf(step);
  return index > 0 ? VEHICLE_PREVIEW_STEPS[index - 1] : null;
}
