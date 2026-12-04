import { CameraView, useCameraPermissions } from 'expo-camera';
import { ArrowLeft, Camera, Flashlight, ImagePlus, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Image, Linking, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/bookings';
import { themeColors } from '@/constants/theme';
import { pickImageFromDevice } from '@/lib/customer/image-picker';
import { getLicenseGuide, type CameraSize } from '@/lib/customer/license-camera';
import { discardLicensePhoto, prepareLicensePhoto } from '@/services/documents/license-camera';
import type { LicenseOcrFields } from '@/validation/profile/license-ocr';

export type LicenseCameraProps = {
  side: 'front' | 'back';
  initialUri?: string;
  onBack: () => void;
  onClose: () => void;
  onUse: (uri: string, fields: LicenseOcrFields | undefined, owned: boolean) => void;
  checkImage: (uri: string, signal: AbortSignal) => Promise<LicenseOcrFields | undefined>;
};

export function LicenseCamera({ side, initialUri = '', onBack, onClose, onUse, checkImage }: LicenseCameraProps) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const alive = useRef(true);
  const working = useRef(false);
  const captureAttempt = useRef<object | null>(null);
  const validation = useRef<AbortController | null>(null);
  const ownedPhoto = useRef<string | null>(null);
  const picking = useRef(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [area, setArea] = useState<CameraSize>({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState(initialUri);
  const photoRef = useRef(initialUri);
  const [mountError, setMountError] = useState(false);
  const [cameraVersion, setCameraVersion] = useState(0);
  const [scanFailed, setScanFailed] = useState(false);
  const previewWidth = Math.min(area.width, area.height * 0.75);
  const preview = { width: previewWidth, height: previewWidth / 0.75 };
  const guide = previewWidth > 0 ? getLicenseGuide(preview) : null;

  useEffect(() => {
    alive.current = true;
    const listener = AppState.addEventListener('change', state => {
      setForeground(state === 'active');
      setReady(false);
      setTorch(false);
      if (state !== 'active' && !picking.current) {
        captureAttempt.current = null;
        validation.current?.abort();
      }
      if (state === 'active') void getPermission().catch(() => undefined);
    });
    return () => {
      alive.current = false;
      captureAttempt.current = null;
      validation.current?.abort();
      listener.remove();
      discardLicensePhoto(ownedPhoto.current);
    };
  }, [getPermission]);

  const retake = () => {
    if (!alive.current || working.current) return;
    discardLicensePhoto(ownedPhoto.current);
    ownedPhoto.current = null;
    setPhoto('');
    photoRef.current = '';
    setScanFailed(false);
    setMountError(false);
    setCameraVersion(value => value + 1);
    setReady(false);
  };

  const showError = (message: string) => {
    if (!alive.current) return;
    setScanFailed(true);
    Alert.alert('Image not accepted', message, [
      { text: 'Retake', onPress: retake },
      { text: 'Choose image from gallery', onPress: () => { void pickImage(); } },
    ]);
  };

  const checkAndUse = async (uri: string) => {
    const controller = new AbortController();
    validation.current = controller;
    setScanFailed(false);
    try {
      const fields = await checkImage(uri, controller.signal);
      if (!alive.current || controller.signal.aborted) return;
      const owned = ownedPhoto.current === uri;
      if (owned) ownedPhoto.current = null;
      onUse(uri, fields, owned);
    } catch (error) {
      if (!controller.signal.aborted) showError(error instanceof Error ? error.message : 'Choose a clearer image.');
    } finally { validation.current = null; }
  };

  const confirmPhoto = async () => {
    const uri = photoRef.current;
    if (!uri || working.current || !alive.current) return;
    working.current = true;
    setBusy(true);
    try { await checkAndUse(uri); }
    finally { working.current = false; if (alive.current) setBusy(false); }
  };

  const pickImage = async () => {
    if (working.current || !alive.current) return;
    working.current = true;
    picking.current = true;
    setBusy(true);
    setTorch(false);
    try {
      const result = await pickImageFromDevice();
      if (!alive.current) return;
      if (result.error) {
        Alert.alert('Choose image', result.error === 'too-large' ? 'Maximum image size is 5 MB.' : result.error === 'permission-denied' ? 'Allow photo access in Settings.' : 'Could not open your photos.', [
          { text: 'Cancel', style: 'cancel' }, result.error === 'permission-denied'
            ? { text: 'Open settings', onPress: () => { if (alive.current) void Linking.openSettings().catch(() => undefined); } }
            : { text: 'Choose image from gallery', onPress: () => { void pickImage(); } },
        ]);
        return;
      }
      if (!result.uri) return;
      discardLicensePhoto(ownedPhoto.current);
      ownedPhoto.current = null;
      setPhoto(result.uri);
      photoRef.current = result.uri;
      picking.current = false;
      await checkAndUse(result.uri);
    } finally {
      picking.current = false;
      working.current = false;
      if (alive.current) setBusy(false);
    }
  };

  const capture = async () => {
    if (!alive.current || !ready || !camera.current || working.current || !foreground) return;
    working.current = true;
    const attempt = {};
    captureAttempt.current = attempt;
    const isCurrent = () => alive.current && captureAttempt.current === attempt;
    setBusy(true);
    try {
      const image = await camera.current.takePictureAsync({ quality: 1, skipProcessing: false });
      if (alive.current) setTorch(false);
      if (!isCurrent()) { if (image) discardLicensePhoto(image.uri); return; }
      if (!image) throw new Error('Could not capture the image.');
      const uri = await prepareLicensePhoto(image, preview);
      if (!isCurrent()) { discardLicensePhoto(uri); return; }
      ownedPhoto.current = uri;
      setPhoto(uri);
      photoRef.current = uri;
      setReady(false);
      await checkAndUse(uri);
    } catch {
      if (isCurrent()) Alert.alert('Capture failed', 'Hold steady and try again.', [
        { text: 'Choose image from gallery', onPress: () => { void pickImage(); } },
        { text: 'Retake', onPress: retake },
      ]);
    } finally {
      working.current = false;
      if (alive.current) setBusy(false);
    }
  };

  const askPermission = async () => {
    if (!alive.current) return;
    try {
      if (permission?.canAskAgain === false) await Linking.openSettings();
      else await requestPermission();
    } catch { Alert.alert('Camera unavailable', 'Choose an image or try again.'); }
  };

  return (
    <Modal animationType="slide" visible statusBarTranslucent navigationBarTranslucent onRequestClose={onBack}>
      <View className="flex-1 bg-background" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <View className="min-h-control flex-row items-center gap-3 border-b border-border px-screen py-2">
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={onBack} className="min-h-12 min-w-12 items-center justify-center"><ArrowLeft color={themeColors.foreground} size={22} /></Pressable>
          <Text accessibilityRole="header" className="font-sans flex-1 text-title font-semibold text-foreground">License {side}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel upload" onPress={onClose} className="min-h-12 min-w-12 items-center justify-center"><X color={themeColors.foreground} size={22} /></Pressable>
        </View>
        <View className="flex-1 items-center justify-center" onLayout={({ nativeEvent }) => setArea(nativeEvent.layout)}>
          {photo ? <Image accessibilityLabel={`License ${side} preview`} source={{ uri: photo }} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
            : !permission ? <ActivityIndicator accessibilityLabel="Loading camera" color={themeColors.primary} />
            : !permission.granted ? <View className="gap-4 px-screen"><Text className="font-sans text-center text-body text-foreground">Allow camera access to capture your license.</Text><ActionButton label={permission.canAskAgain === false ? 'Open settings' : 'Allow camera'} onPress={() => { void askPermission(); }} /></View>
            : mountError ? <View className="gap-4 px-screen"><Text className="font-sans text-center text-body text-foreground">Camera unavailable</Text><ActionButton label="Retake" onPress={retake} /></View>
            : guide && foreground && !picking.current ? <View style={{ width: preview.width, height: preview.height }}>
              <CameraView key={cameraVersion} ref={camera} style={{ flex: 1 }} facing="back" mode="picture" ratio="4:3" flash="off" enableTorch={torch} animateShutter={false}
                onCameraReady={() => setReady(true)} onMountError={() => { setMountError(true); setReady(false); setTorch(false); }} />
              <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
                <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: guide.y, backgroundColor: themeColors.foreground + 'B3' }} />
                <View style={{ position: 'absolute', top: guide.y + guide.height, bottom: 0, left: 0, right: 0, backgroundColor: themeColors.foreground + 'B3' }} />
                <View style={{ position: 'absolute', top: guide.y, left: 0, width: guide.x, height: guide.height, backgroundColor: themeColors.foreground + 'B3' }} />
                <View style={{ position: 'absolute', top: guide.y, right: 0, width: guide.x, height: guide.height, backgroundColor: themeColors.foreground + 'B3' }} />
                <View style={{ position: 'absolute', top: guide.y, left: guide.x, width: guide.width, height: guide.height, borderWidth: 3, borderRadius: 10, borderColor: themeColors.primary }} />
              </View>
            </View> : <ActivityIndicator accessibilityLabel="Starting camera" color={themeColors.primary} />}
          {busy ? <View accessibilityLiveRegion="polite" className="absolute inset-0 items-center justify-center gap-3 bg-background/90"><ActivityIndicator color={themeColors.primary} /><Text className="font-sans text-body text-foreground">{side === 'front' ? 'Checking front…' : 'Checking image…'}</Text></View> : null}
        </View>
        <View className="gap-3 px-screen py-4">
          {photo ? <View className="flex-row gap-3"><ActionButton className="flex-1" label="Retake" disabled={busy} onPress={retake} />{!scanFailed ? <ActionButton className="flex-1" variant="primary" label="Continue" disabled={busy} onPress={() => { void confirmPhoto(); }} /> : null}</View>
            : permission?.granted && !mountError ? <View className="flex-row items-center justify-center gap-6">
              <Pressable accessibilityRole="button" accessibilityLabel={torch ? 'Turn torch off' : 'Turn torch on'} accessibilityState={{ selected: torch, disabled: busy || !ready }} disabled={busy || !ready} onPress={() => setTorch(value => !value)} className="min-h-12 min-w-12 items-center justify-center"><Flashlight size={24} color={torch ? themeColors.primary : themeColors.foreground} /></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Take license ${side} photo`} accessibilityState={{ disabled: busy || !ready }} disabled={busy || !ready} onPress={() => { void capture(); }} className="h-20 w-20 items-center justify-center rounded-full border-4 border-primary bg-surface"><Camera size={30} color={themeColors.primary} /></Pressable>
              <View className="w-12" />
            </View> : null}
          <ActionButton icon={ImagePlus} label="Choose image from gallery" disabled={busy} onPress={() => { void pickImage(); }} />
        </View>
      </View>
    </Modal>
  );
}
