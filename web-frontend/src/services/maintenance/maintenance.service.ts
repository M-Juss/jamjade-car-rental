import { managementApiPath } from "@/services/management/portal";
import { apiDelete, apiGet, apiPost, apiPut } from "@/services/http";
import {
  toConditionRequest,
  type VehicleConditionUpdateRequestPayload,
  type VehicleInspectionRecord,
  type VehicleRecord,
} from "@/services/vehicle";
import type {
  CancelMaintenanceFormValues,
  CompleteMaintenanceFormValues,
  MaintenancePlanFormValues,
  RescheduleMaintenanceFormValues,
  ScheduleMaintenanceFormValues,
} from "@/validations/maintenance/schemas";
import type { MaintenancePlan, MaintenanceRecord, MaintenanceSummary } from "./types";
import { refreshManagementCounts } from "@/services/management/navigation.service";

// Scheduled and in-progress work drives the sidebar Maintenance badge.
async function withCountRefresh<T>(request: Promise<T>) {
  const result = await request;
  refreshManagementCounts();
  return result;
}

const nullableNumber = (value?: string) => value ? Number(value) : null;
const nullableText = (value?: string) => value?.trim() || null;

function dateBoundary(value: string, endOfDay = false) {
  return new Date(`${value}T${endOfDay ? "23:59:59" : "00:00:00"}+08:00`).toISOString();
}

export async function getMaintenanceRecords(vehicleId?: string) {
  const query = vehicleId ? `?vehicle_id=${encodeURIComponent(vehicleId)}&per_page=100` : "?per_page=100";
  return (await apiGet<MaintenanceRecord[]>(managementApiPath(`/maintenance${query}`))).data;
}

export async function getVehicleMaintenanceHistory(vehicleId: string) {
  const records: MaintenanceRecord[] = [];
  let page = 1;
  let lastPage = 1;

  do {
    const response = await apiGet<MaintenanceRecord[]>(
      managementApiPath(`/maintenance?vehicle_id=${encodeURIComponent(vehicleId)}&per_page=100&page=${page}`),
    );
    records.push(...response.data);
    lastPage = Number(response.meta?.last_page ?? 1);
    page += 1;
  } while (page <= lastPage);

  return records.filter((record) => record.vehicleId === vehicleId
    && (record.status === "completed" || record.status === "cancelled"));
}

export async function getMaintenancePlans(vehicleId?: string) {
  const path = vehicleId ? managementApiPath(`/vehicles/${vehicleId}/maintenance-plans`) : managementApiPath("/maintenance-plans");
  return (await apiGet<MaintenancePlan[]>(path)).data;
}

export async function getMaintenanceSummary() {
  return (await apiGet<MaintenanceSummary>(managementApiPath("/maintenance/summary"))).data;
}

export async function getMaintenanceVehicles() {
  return (await apiGet<VehicleRecord[]>(managementApiPath("/maintenance/vehicles"))).data;
}

export async function createMaintenancePlan(values: MaintenancePlanFormValues) {
  return (await apiPost<MaintenancePlan>(managementApiPath("/maintenance-plans"), {
    vehicle_id: Number(values.vehicleId),
    name: values.name,
    category: values.category,
    description: nullableText(values.description),
    trigger_type: values.triggerType,
    interval_km: values.triggerType === "date" ? null : nullableNumber(values.intervalKm),
    interval_days: values.triggerType === "mileage" ? null : nullableNumber(values.intervalDays),
  })).data;
}

export async function updateMaintenancePlan(planId: string, values: MaintenancePlanFormValues) {
  return (await apiPut<MaintenancePlan>(managementApiPath(`/maintenance-plans/${planId}`), {
    name: values.name,
    category: values.category,
    description: nullableText(values.description),
    trigger_type: values.triggerType,
    interval_km: values.triggerType === "date" ? null : nullableNumber(values.intervalKm),
    interval_days: values.triggerType === "mileage" ? null : nullableNumber(values.intervalDays),
  })).data;
}

export async function deleteMaintenancePlan(planId: string) {
  return (await apiDelete<{ deleted: boolean; archived: boolean }>(managementApiPath(`/maintenance-plans/${planId}`))).data;
}

export async function scheduleMaintenance(values: ScheduleMaintenanceFormValues) {
  return (await withCountRefresh(apiPost<MaintenanceRecord>(managementApiPath("/maintenance"), {
    vehicle_id: Number(values.vehicleId),
    maintenance_plan_id: values.planId ? Number(values.planId) : null,
    title: values.planId ? null : nullableText(values.title),
    category: values.planId ? null : values.category,
    scheduled_start: dateBoundary(values.scheduledStart),
    scheduled_end: dateBoundary(values.scheduledEnd, true),
    service_provider: nullableText(values.serviceProvider),
    description: nullableText(values.description),
    notes: nullableText(values.notes),
  }))).data;
}

export async function rescheduleMaintenance(recordId: string, values: RescheduleMaintenanceFormValues) {
  return (await withCountRefresh(apiPut<MaintenanceRecord>(managementApiPath(`/maintenance/${recordId}/reschedule`), {
    scheduled_start: dateBoundary(values.scheduledStart),
    scheduled_end: dateBoundary(values.scheduledEnd, true),
  }))).data;
}

export async function startMaintenance(recordId: string) {
  return (await withCountRefresh(apiPost<MaintenanceRecord>(managementApiPath(`/maintenance/${recordId}/start`)))).data;
}

export async function completeMaintenance(recordId: string, values: CompleteMaintenanceFormValues) {
  return (await withCountRefresh(apiPost<MaintenanceRecord>(managementApiPath(`/maintenance/${recordId}/complete`), {
    odometer_at_completion: nullableNumber(values.odometerAtCompletion),
    service_provider: nullableText(values.serviceProvider),
    labor_cost: nullableNumber(values.laborCost),
    parts_cost: nullableNumber(values.partsCost),
    other_cost: nullableNumber(values.otherCost),
    notes: nullableText(values.notes),
    condition_changed: values.conditionChanged ? values.conditionChanged === "yes" : null,
  }))).data;
}

export async function cancelMaintenance(recordId: string, values: CancelMaintenanceFormValues) {
  return (await withCountRefresh(apiPost<MaintenanceRecord>(managementApiPath(`/maintenance/${recordId}/cancel`), {
    reason: nullableText(values.reason),
  }))).data;
}

export async function getMaintenanceCompletionCondition(recordId: string) {
  return (await apiGet<VehicleInspectionRecord>(
    managementApiPath(`/maintenance/${recordId}/completion-condition`),
  )).data;
}

export async function finalizeMaintenanceCondition(
  recordId: string,
  payload: VehicleConditionUpdateRequestPayload,
) {
  return (await withCountRefresh(apiPost<MaintenanceRecord>(
    managementApiPath(`/maintenance/${recordId}/completion-condition`),
    {
      reason: payload.reason,
      notes: payload.notes || null,
      condition: toConditionRequest(payload.condition),
    },
  ))).data;
}

export async function linkMaintenanceCondition(recordId: string, inspectionId: string) {
  return (await apiPost<MaintenanceRecord>(managementApiPath(`/maintenance/${recordId}/condition`), {
    inspection_id: Number(inspectionId),
  })).data;
}
