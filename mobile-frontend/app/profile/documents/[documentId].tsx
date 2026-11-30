import { Redirect, useLocalSearchParams, type Href } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useDocumentPrivacyAgreement } from '@/components/profile/DocumentPrivacyNotice';
import { ProfileDocumentVerificationForm } from '@/forms/profile/ProfileDocumentVerificationForm';
import { isCustomerDocumentId } from '@/lib/customer/document-verification';
import { InvalidDocumentScreen } from '@/screens/profile/DocumentVerificationListScreen';
import { LicenseDocumentScreen } from '@/screens/profile/LicenseDocumentScreen';
import { themeColors } from '@/constants/theme';

export default function DocumentUploadRoute() {
  const { accepted, isLoading } = useDocumentPrivacyAgreement();
  const params = useLocalSearchParams<{
    documentId?: string | string[];
    source?: string | string[];
  }>();
  const documentId = Array.isArray(params.documentId)
    ? params.documentId[0]
    : params.documentId;
  const source = Array.isArray(params.source) ? params.source[0] : params.source;

  if (!documentId || !isCustomerDocumentId(documentId)) {
    return <InvalidDocumentScreen />;
  }

  if (isLoading) {
    return <View className="flex-1 items-center justify-center bg-background"><ActivityIndicator accessibilityLabel="Loading document agreement" color={themeColors.primary} /></View>;
  }

  if (!accepted) {
    return <Redirect href={`/profile/documents${source === 'onboarding' ? '?source=onboarding' : ''}` as Href} />;
  }

  if (documentId === 'driver-license') return <LicenseDocumentScreen isOnboardingFlow={source === 'onboarding'} />;

  return (
    <ProfileDocumentVerificationForm
      documentId={documentId}
      isOnboardingFlow={source === 'onboarding'}
    />
  );
}
