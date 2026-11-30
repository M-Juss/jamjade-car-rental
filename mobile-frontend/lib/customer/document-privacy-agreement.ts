import * as SecureStore from 'expo-secure-store';

export const DOCUMENT_PRIVACY_VERSION = 'document-privacy-v1';

type Agreement = { accepted: boolean; isLoading: boolean; isSaving: boolean; error: string };
const guestAgreement: Agreement = { accepted: false, isLoading: false, isSaving: false, error: '' };
const agreements = new Map<number, Agreement>();
const restores = new Map<number, Promise<void>>();
const listeners = new Set<() => void>();

function storageKey(userId: number) {
  return `jamjade.mobile.document_privacy.${userId}`;
}

export function subscribeDocumentPrivacyAgreement(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getDocumentPrivacyAgreement(userId: number | null): Agreement {
  if (userId === null) return guestAgreement;
  let agreement = agreements.get(userId);
  if (!agreement) {
    agreement = { ...guestAgreement, isLoading: true };
    agreements.set(userId, agreement);
  }
  return agreement;
}

function update(userId: number, changes: Partial<Agreement>) {
  agreements.set(userId, { ...getDocumentPrivacyAgreement(userId), ...changes });
  listeners.forEach(listener => listener());
}

export async function restoreDocumentPrivacyAgreement(userId: number) {
  if (!getDocumentPrivacyAgreement(userId).isLoading) return;
  const pending = restores.get(userId);
  if (pending) return pending;
  const restore = (async () => {
    try {
      const version = await SecureStore.getItemAsync(storageKey(userId));
      update(userId, { accepted: version === DOCUMENT_PRIVACY_VERSION, isLoading: false, error: '' });
    } catch {
      update(userId, { accepted: false, isLoading: false, error: 'Your saved agreement could not be loaded. Check the box to agree again.' });
    }
  })();
  restores.set(userId, restore);
  try { await restore; }
  finally { restores.delete(userId); }
}

export async function saveDocumentPrivacyAgreement(userId: number, accepted: boolean) {
  await restoreDocumentPrivacyAgreement(userId);
  if (getDocumentPrivacyAgreement(userId).isSaving) return;
  update(userId, { isSaving: true, error: '' });
  try {
    if (accepted) {
      await SecureStore.setItemAsync(storageKey(userId), DOCUMENT_PRIVACY_VERSION);
    } else {
      await SecureStore.deleteItemAsync(storageKey(userId));
    }
    update(userId, { accepted, isSaving: false });
  } catch {
    update(userId, { isSaving: false, error: 'Could not save your agreement. Please try again.' });
  }
}

export async function invalidateDocumentPrivacyAgreement(userId: number) {
  await restoreDocumentPrivacyAgreement(userId);
  update(userId, { accepted: false });
  await saveDocumentPrivacyAgreement(userId, false);
}
