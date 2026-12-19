"use client";

import { ClearFiltersButton } from "@/components/common/tables/ClearFiltersButton";
import { TableToolbar } from "@/components/common/tables/TableToolbar";

import { ManagementPageHeading } from "@/modules/management/shell/components/ManagementPageHeading";
import { ManagementPageActions } from "@/modules/management/shell/components/ManagementPageActions";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  Clock3,
  Loader2,
  Plus,
  Settings,
  Wrench,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FilterSelect } from "@/components/common/forms/FilterSelect";
import { SearchInput } from "@/components/common/forms/SearchInput";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { KpiCard } from "@/components/common/data-display/KpiCard";
import { KpiGrid } from "@/components/common/data-display/KpiGrid";
import { PendingCountBadge } from "@/components/common/PendingCountBadge";
import { CancelMaintenanceDialog } from "@/forms/maintenance/records/CancelMaintenanceDialog";
import { MaintenanceLifecycleDialog } from "@/forms/maintenance/records/MaintenanceLifecycleDialog";
import { MaintenancePlanDialog } from "@/forms/maintenance/plans/MaintenancePlanDialog";
import { RescheduleMaintenanceDialog } from "@/forms/maintenance/records/RescheduleMaintenanceDialog";
import { ScheduleMaintenanceDialog } from "@/forms/maintenance/records/ScheduleMaintenanceDialog";
import { UpdateConditionDialog } from "@/forms/vehicle/condition/UpdateConditionDialog";
import { appToast } from "@/lib/toast";
import { getAuthenticatedUser } from "@/services/auth";
import {
  deleteMaintenancePlan,
  finalizeMaintenanceCondition,
  getMaintenanceCompletionCondition,
  getMaintenancePlans,
  getMaintenanceRecords,
  getMaintenanceSummary,
  getMaintenanceVehicles,
  type MaintenancePlan,
  type MaintenanceRecord,
  type MaintenanceSummary,
} from "@/services/maintenance";
import type {
  VehicleInspectionRecord,
  VehicleRecord,
} from "@/services/vehicle";
import type { VehicleConditionUpdateFormValues } from "@/validations/vehicle/schemas";
import {
  MaintenanceHistoryTable,
  MaintenancePlansTable,
  ScheduledMaintenanceTable,
} from "./components/MaintenanceTables";
import { useManagementSession } from "@/modules/management/shell/context/ManagementSessionProvider";
import { MaintenanceDetailsDialog } from "./components/MaintenanceDetailsDialog";

type ModuleTab = "plans" | "active" | "history";

type MaintenanceModuleProps = {
  fixedVehicleId?: string;
  compact?: boolean;
};

export function MaintenanceModule({
  fixedVehicleId,
  compact = false,
}: MaintenanceModuleProps) {
  const { user } = useManagementSession();
  const canManagePlans =
    user?.permissions?.includes("manage maintenance plans") ?? false;
  const [records, setRecords] = useState<MaintenanceRecord[]>([]);
  const [plans, setPlans] = useState<MaintenancePlan[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [summary, setSummary] = useState<MaintenanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<ModuleTab>("plans");
  const [statusFilter, setStatusFilter] = useState("all");
  const [planOpen, setPlanOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<MaintenancePlan>();
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [initialPlanId, setInitialPlanId] = useState<string>();
  const [lifecycle, setLifecycle] = useState<{
    record: MaintenanceRecord;
    mode: "start" | "complete";
  } | null>(null);
  const [rescheduleRecord, setRescheduleRecord] =
    useState<MaintenanceRecord | null>(null);
  const [cancelRecord, setCancelRecord] = useState<MaintenanceRecord | null>(
    null,
  );
  const [detailsRecord, setDetailsRecord] = useState<MaintenanceRecord | null>(
    null,
  );
  const [deletePlan, setDeletePlan] = useState<MaintenancePlan | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [conditionFlow, setConditionFlow] = useState<{
    record: MaintenanceRecord;
    currentCondition: VehicleInspectionRecord;
    seats: number;
    vehicleType?: string | null;
    personnelName?: string;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [nextRecords, nextPlans, nextVehicles, nextSummary] =
        await Promise.all([
          getMaintenanceRecords(fixedVehicleId),
          getMaintenancePlans(fixedVehicleId),
          getMaintenanceVehicles(),
          getMaintenanceSummary(),
        ]);
      setRecords(nextRecords);
      setPlans(nextPlans);
      setVehicles(nextVehicles);
      setSummary(nextSummary);
    } catch {
      setError(
        "Maintenance information could not be loaded. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }, [fixedVehicleId]);

  useEffect(() => {
    async function loadMaintenance() {
      await load();
    }
    void loadMaintenance();
  }, [load]);

  const normalizedSearch = search.trim().toLowerCase();
  const filteredPlans = useMemo(
    () =>
      plans.filter(
        (plan) =>
          (statusFilter === "all" || plan.dueStatus === statusFilter) &&
          `${plan.vehicle?.name ?? ""} ${plan.name} ${plan.categoryLabel}`
            .toLowerCase()
            .includes(normalizedSearch),
      ),
    [normalizedSearch, plans, statusFilter],
  );
  const filteredActive = useMemo(
    () =>
      records.filter(
        (record) =>
          ["scheduled", "in_progress"].includes(record.status) &&
          (statusFilter === "all" || record.status === statusFilter) &&
          `${record.vehicle?.name ?? ""} ${record.title} ${record.serviceProvider ?? ""}`
            .toLowerCase()
            .includes(normalizedSearch),
      ),
    [normalizedSearch, records, statusFilter],
  );
  const filteredHistory = useMemo(
    () =>
      records.filter(
        (record) =>
          ["completed", "cancelled"].includes(record.status) &&
          (statusFilter === "all" || record.status === statusFilter) &&
          `${record.vehicle?.name ?? ""} ${record.title} ${record.serviceProvider ?? ""}`
            .toLowerCase()
            .includes(normalizedSearch),
      ),
    [normalizedSearch, records, statusFilter],
  );

  const summaryItems = [
    {
      label: "Due Soon",
      value: fixedVehicleId
        ? plans.filter((plan) => plan.dueStatus === "due_soon").length
        : summary?.dueSoon,
    },
    {
      label: "Overdue",
      value: fixedVehicleId
        ? plans.filter((plan) => plan.dueStatus === "overdue").length
        : summary?.overdue,
    },
    {
      label: "Scheduled",
      value: fixedVehicleId
        ? records.filter((record) => record.status === "scheduled").length
        : summary?.scheduled,
    },
    {
      label: "In Progress",
      value: fixedVehicleId
        ? records.filter((record) => record.status === "in_progress").length
        : summary?.inProgress,
    },
  ];

  const activeMaintenanceCount = fixedVehicleId
    ? records.filter((record) => record.status === "scheduled" || record.status === "in_progress").length
    : summary ? summary.scheduled + summary.inProgress : null;

  const statusOptions =
    tab === "plans"
      ? [
          ["all", "All Conditions"],
          ["upcoming", "Upcoming"],
          ["due_soon", "Due Soon"],
          ["due", "Due"],
          ["overdue", "Overdue"],
        ]
      : tab === "active"
        ? [
            ["all", "All Status"],
            ["scheduled", "Scheduled"],
            ["in_progress", "In Progress"],
          ]
        : [
            ["all", "All Status"],
            ["completed", "Completed"],
            ["cancelled", "Cancelled"],
          ];

  const openSchedule = (planId?: string) => {
    setInitialPlanId(planId);
    setScheduleOpen(true);
  };

  const openConditionFlow = async (record: MaintenanceRecord) => {
    try {
      const vehicle = vehicles.find((item) => item.id === record.vehicleId);
      if (!vehicle) throw new Error("Vehicle unavailable");
      const [currentCondition, auth] = await Promise.all([
        getMaintenanceCompletionCondition(record.id),
        getAuthenticatedUser(),
      ]);
      setConditionFlow({
        record,
        currentCondition,
        seats: vehicle.seats,
        vehicleType: vehicle.vehicleType,
        personnelName: auth.user.name,
      });
      await load();
    } catch {
      appToast.error(
        "Vehicle Condition verification could not be loaded. Please try again.",
      );
    }
  };

  const finalizeCondition = async (
    values: VehicleConditionUpdateFormValues,
  ) => {
    if (!conditionFlow) return;
    await finalizeMaintenanceCondition(conditionFlow.record.id, values);
  };

  const confirmDelete = async () => {
    if (!deletePlan) return;
    try {
      setIsDeleting(true);
      const result = await deleteMaintenancePlan(deletePlan.id);
      appToast.success(
        result.deleted
          ? "Unused maintenance plan deleted successfully."
          : "Maintenance plan archived successfully. Its history was preserved.",
      );
      setDeletePlan(null);
      await load();
    } catch {
      appToast.error(
        "The maintenance plan could not be deleted. Resolve active maintenance and try again.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" />
        Loading maintenance
      </div>
    );
  }

  const tableToolbar = (
    <CardContent className="border-b border-border p-4">
      <TableToolbar
        search={
          <SearchInput
            value={search}
            onValueChange={setSearch}
            placeholder="Search maintenance..."
            wrapperClassName="min-w-[180px] flex-1"
          />
        }
      >
        <FilterSelect
          value={statusFilter}
          onValueChange={setStatusFilter}
          ariaLabel="Filter maintenance records by status"
          className="sm:w-[170px]"
          options={statusOptions.map(([value, label]) => ({ value, label }))}
        />
        <ClearFiltersButton
          visible={Boolean(search || statusFilter !== "all")}
          onClear={() => { setSearch(""); setStatusFilter("all"); }}
        />
      </TableToolbar>
    </CardContent>
  );

  return (
    <section
      className={
        compact
          ? "space-y-4"
          : "min-h-screen space-y-5 bg-background p-4 md:p-6 lg:p-8"
      }
    >
      <ManagementPageHeading
        title={compact ? "Vehicle Maintenance" : "Maintenance"}
        size={compact ? "compact" : "default"}
        description="Manage maintenance plans, scheduled work, and service history."
        actions={
          <ManagementPageActions label="Maintenance actions" actions={[
            ...(canManagePlans ? [{
              label: "Add Plan", icon: <Settings />, variant: "outline" as const,
              onClick: () => { setEditingPlan(undefined); setPlanOpen(true); },
            }] : []),
            { label: "Custom Maintenance", icon: <Plus />, onClick: () => openSchedule() },
          ]} />
        }
      />

      {error ? (
        <Card className="rounded-2xl border border-destructive-border bg-destructive-surface shadow-none">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm text-destructive">
              <AlertCircle size={16} />
              {error}
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void load()}
            >
              Try Again
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <KpiGrid>
        {summaryItems.map(({ label, value }, index) => {
          const icons = [Clock3, AlertCircle, CalendarClock, Wrench] as const;
          return (
            <KpiCard
              key={label}
              label={label}
              value={value ?? 0}
              icon={icons[index]}
            />
          );
        })}
      </KpiGrid>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value as ModuleTab);
          setStatusFilter("all");
        }}
      >
        <TabsList aria-label="Maintenance sections">
          <TabsTrigger value="plans">Maintenance Plans</TabsTrigger>
          <TabsTrigger value="active" className="relative">
            Scheduled &amp; Active
            <PendingCountBadge count={activeMaintenanceCount} label="scheduled or in-progress maintenance" error={Boolean(error)} className="right-0 top-0 size-5" />
          </TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>



        <TabsContent value="plans">
          <MaintenancePlansTable
            toolbar={tableToolbar}
            canManagePlans={canManagePlans}
            paginationKey={`${search}|${statusFilter}`}
            plans={filteredPlans}
            onSchedule={openSchedule}
            onEdit={(plan) => {
              setEditingPlan(plan);
              setPlanOpen(true);
            }}
            onDelete={setDeletePlan}
          />
        </TabsContent>
        <TabsContent value="active">
          <ScheduledMaintenanceTable
            toolbar={tableToolbar}
            paginationKey={`${search}|${statusFilter}`}
            records={filteredActive}
            onView={setDetailsRecord}
            onStart={(record) => setLifecycle({ record, mode: "start" })}
            onComplete={(record) => setLifecycle({ record, mode: "complete" })}
            onReschedule={setRescheduleRecord}
            onCancel={setCancelRecord}
            onCondition={(record) => void openConditionFlow(record)}
          />
        </TabsContent>
        <TabsContent value="history">
          <MaintenanceHistoryTable
            toolbar={tableToolbar}
            paginationKey={`${search}|${statusFilter}`}
            records={filteredHistory}
            onView={setDetailsRecord}
          />
        </TabsContent>
      </Tabs>

      <MaintenancePlanDialog
        open={planOpen}
        onOpenChange={(open) => {
          setPlanOpen(open);
          if (!open) setEditingPlan(undefined);
        }}
        vehicles={vehicles}
        fixedVehicleId={fixedVehicleId}
        editingPlan={editingPlan}
        onSaved={() => void load()}
      />
      <ScheduleMaintenanceDialog
        open={scheduleOpen}
        onOpenChange={(open) => {
          setScheduleOpen(open);
          if (!open) setInitialPlanId(undefined);
        }}
        vehicles={vehicles}
        plans={plans}
        fixedVehicleId={fixedVehicleId}
        initialPlanId={initialPlanId}
        onSaved={() => {
          setTab("active");
          setStatusFilter("all");
          setSearch("");
          void load();
        }}
      />
      <MaintenanceLifecycleDialog
        record={lifecycle?.record ?? null}
        mode={lifecycle?.mode ?? null}
        onOpenChange={() => setLifecycle(null)}
        onSaved={() => void load()}
        onConditionRequired={(record) => void openConditionFlow(record)}
      />
      <RescheduleMaintenanceDialog
        record={rescheduleRecord}
        vehicle={vehicles.find(
          (vehicle) => vehicle.id === rescheduleRecord?.vehicleId,
        )}
        onOpenChange={() => setRescheduleRecord(null)}
        onSaved={() => void load()}
      />
      <CancelMaintenanceDialog
        record={cancelRecord}
        onOpenChange={() => setCancelRecord(null)}
        onSaved={() => void load()}
      />
      <MaintenanceDetailsDialog
        record={detailsRecord}
        onOpenChange={() => setDetailsRecord(null)}
      />

      {conditionFlow ? (
        <UpdateConditionDialog
          open
          onOpenChange={(open) => {
            if (!open) setConditionFlow(null);
          }}
          vehicleId={conditionFlow.record.vehicleId}
          seats={conditionFlow.seats}
          vehicleType={conditionFlow.vehicleType}
          currentCondition={{
            ...conditionFlow.currentCondition,
            odometer:
              conditionFlow.record.odometerAtCompletion ??
              conditionFlow.currentCondition.odometer,
          }}
          personnelName={conditionFlow.personnelName}
          defaultReason={
            conditionFlow.record.category === "body_repair"
              ? "repair_completed"
              : "maintenance_completed"
          }
          reasonLocked
          finalizeCondition={finalizeCondition}
          successMessage="Vehicle Condition verified and maintenance completed successfully."
          onSaved={async () => {
            setConditionFlow(null);
            await load();
          }}
        />
      ) : null}

      <AlertDialog
        open={Boolean(deletePlan)}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeletePlan(null);
        }}
      >
        <AlertDialogContent className="max-w-[430px] rounded-2xl border border-border shadow-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Maintenance Plan?</AlertDialogTitle>
            <AlertDialogDescription>
              {deletePlan?.hasHistory
                ? `“${deletePlan.name}” has maintenance history, so it will be archived and the history will remain.`
                : `Delete “${deletePlan?.name}”? This unused plan will be removed.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>
              Keep Plan
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {isDeleting ? "Deleting..." : "Delete Plan"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
