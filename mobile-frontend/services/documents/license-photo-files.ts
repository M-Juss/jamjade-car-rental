import { File } from 'expo-file-system';

// Call only for temporary captures owned by this flow, never gallery originals.
export function discardLicensePhoto(uri: string | null) {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // OS cache eviction is the fallback if an owned temporary cannot be deleted.
  }
}
