import { Badge } from "@/components/ui/badge";
import type { DrivingGradeRemark } from "@/services/fleet/fleet.service";

export const drivingRemarkOptions: { value: DrivingGradeRemark; label: string }[] = [
  { value: "great", label: "Great" },
  { value: "good", label: "Good" },
  { value: "average", label: "Average" },
  { value: "poor", label: "Poor" },
];

const remarkStyles: Record<DrivingGradeRemark, string> = {
  great: "border-success-border bg-success-surface text-success",
  good: "border-border bg-muted text-primary",
  average: "border-border bg-transparent text-foreground",
  poor: "border-destructive-border bg-destructive-surface text-destructive",
};

export function DrivingRemarkBadge({ remark }: { remark?: DrivingGradeRemark | null }) {
  if (!remark) return <span className="text-muted-foreground">—</span>;
  return <Badge variant="outline" className={remarkStyles[remark]}>{drivingRemarkOptions.find(option => option.value === remark)?.label}</Badge>;
}
