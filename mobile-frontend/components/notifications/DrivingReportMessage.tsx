import { Text, View } from 'react-native';

import type { DrivingReportGrade, MobileNotificationRecord } from '@/services/api/types';

const remarks: Record<NonNullable<DrivingReportGrade['remarks']>, { label: string; surface: string; text: string }> = {
  great: { label: 'Great', surface: 'bg-success-surface border-success-border', text: 'text-success' },
  good: { label: 'Good', surface: 'bg-muted border-border', text: 'text-primary' },
  average: { label: 'Average', surface: 'bg-transparent border-border', text: 'text-foreground' },
  poor: { label: 'Poor', surface: 'bg-destructive-surface border-destructive-border', text: 'text-destructive' },
};

export function DrivingReportMessage({ notification }: { notification: MobileNotificationRecord }) {
  const grade = notification.data?.driving_grade;
  const body = notification.data?.report_body;
  // Historical notices keep their original full text without client-side score parsing.
  if (!grade || typeof body !== 'string') {
    return <Text className="font-sans mt-3 text-body leading-6 text-foreground">{notification.fullMessage}</Text>;
  }
  const remark = grade.score !== null && grade.remarks ? remarks[grade.remarks] : null;
  return <View className="mt-3 gap-3">
    <Text className="font-sans text-body font-semibold text-foreground">Overall grade: {grade.score === null ? 'Not graded' : `${grade.score.toFixed(1)} / ${grade.maximum}`}</Text>
    {remark ? <View className="flex-row flex-wrap items-center gap-2">
      <Text className="font-sans text-body text-foreground">Remarks:</Text>
      <View className={`max-w-full self-start rounded-full border px-2 py-0.5 ${remark.surface}`}>
        <Text className={`font-sans text-caption font-medium ${remark.text}`}>{remark.label}</Text>
      </View>
    </View> : null}
    <Text className="font-sans text-body leading-6 text-foreground">{body}</Text>
  </View>;
}
