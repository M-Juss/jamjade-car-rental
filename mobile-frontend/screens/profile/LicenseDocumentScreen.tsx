import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { MetadataList } from '@/components/common/MetadataList';
import { OnboardingScreenFrame } from '@/components/onboarding/OnboardingScreenFrame';
import { DocumentReviewBadge } from '@/components/profile';
import { DocumentImagePreview } from '@/components/profile/DocumentImagePreview';
import { DocumentScreenHeader } from '@/components/profile/DocumentScreenHeader';
import { BottomActionButton } from '@/components/ui/BottomActionButton';
import { LicenseDocumentForm } from '@/forms/profile/LicenseDocumentForm';
import { useCustomer } from '@/lib/customer/customer-store';
import { useAuth } from '@/providers/AuthProvider';
import { formatDisplayDate } from '@/utils/calculateAge';

export function LicenseDocumentScreen({ isOnboardingFlow = false }: { isOnboardingFlow?: boolean }) {
  const router = useRouter();
  const customer = useCustomer();
  const { refreshProfile } = useAuth();
  const focused = useIsFocused();
  const [editing, setEditing] = useState(false);
  const document = customer.submittedLicense;
  const status = customer.documentStatuses['driver-license'];
  const pending = status === 'pending-review';
  const list = () => router.replace(`/profile/documents${isOnboardingFlow ? '?source=onboarding' : ''}` as Href);
  useFocusEffect(useCallback(() => { void refreshProfile().catch(() => undefined); }, [refreshProfile]));

  if (!focused) return <View className="flex-1 bg-background" />;
  if (!pending && (editing || !document)) {
    return <LicenseDocumentForm onCancel={() => { if (document) setEditing(false); else list(); }} onSubmitted={() => setEditing(false)} resubmitting={status === 'verified'} />;
  }

  return <OnboardingScreenFrame action={!pending ? <BottomActionButton label="Edit & resubmit" onPress={() => setEditing(true)} /> : undefined}>
    <DocumentScreenHeader title="Driver’s License" onBack={list}><DocumentReviewBadge status={status} /></DocumentScreenHeader>
    <View className="mt-section gap-section">
      {document?.rejectionReason ? <Text className="font-sans text-body text-destructive">{document.rejectionReason}</Text> : null}
      <View className="rounded-card border border-border bg-surface p-card"><MetadataList items={[
        { label: 'Name', value: document?.fullName || '—' },
        { label: 'Address', value: document?.address || '—' },
        { label: 'License number', value: document?.documentNumber || '—' },
        { label: 'Expiration date', value: document?.expiresAt ? formatDisplayDate(document.expiresAt) : '—' },
        { label: 'DL Codes', value: document?.dlCodes || '—' },
      ]} /></View>
      <DocumentImagePreview label="Front" uri={document?.frontFileUrl || document?.fileUrl || ''} />
      <DocumentImagePreview label="Back" uri={document?.backFileUrl || ''} />
    </View>
  </OnboardingScreenFrame>;
}
