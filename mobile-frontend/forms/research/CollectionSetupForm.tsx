import { zodResolver } from '@hookform/resolvers/zod';
import { BookOpen, Check, ClipboardList, Info, RefreshCcw } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Platform, Pressable, Text, View } from 'react-native';

import { ActionButton, SectionCard } from '@/components/bookings';
import { SelectWithLabel } from '@/components/common/SelectWithLabel';
import { MetadataList } from '@/components/common/MetadataList';
import { CollectionStillness } from '@/components/research/CollectionStillness';
import { ResearchIconButton } from '@/components/research/ResearchControls';
import { themeColors } from '@/constants/theme';
import { ExerciseGuide } from '@/components/research/ExerciseGuide';
import { collectionCatalog, type CollectionState, type ExerciseProtocol, type SetupEvidence } from '@/lib/research/collection';
import { RC_SLOPES } from '@/lib/research/rc-research';
import type { NativeGroupCatalog, NativePhonePower, NativeSetupProgress } from '@/lib/research/native-recorder';
import { collectionExerciseFormSchema, collectionSessionFormSchema, type ExerciseCode } from '@/validation/research/collection';

const intensityPairs = [['LT', 'HLT'], ['RT', 'HRT'], ['SWL', 'HSWL'], ['SWR', 'HSWR']] as const;

export function CollectionSessionForm({ catalog, collection, initialGroupId, stage, busy, onSelectGroup, onOpen, onNewSession, onNewGroup, onMonitoring }: {
  stage: 'group' | 'session'; onSelectGroup: (id: string) => void;
  catalog: NativeGroupCatalog; collection: CollectionState; initialGroupId: string | null; busy: boolean; onOpen: (id: string) => Promise<void>; onNewSession: (id: string) => void; onNewGroup: () => void; onMonitoring: (id: string) => Promise<void>;
}) {
  const { control, handleSubmit, watch, formState: { isSubmitting } } = useForm<{ group_id: string }>({ resolver: zodResolver(collectionSessionFormSchema),
    defaultValues: { group_id: initialGroupId ?? catalog.groups.find(group => group.id === collection.session?.recording_group_id)?.id ?? catalog.groups.find(group => group.id === catalog.selected_group_id)?.id ?? catalog.groups[0]?.id ?? '' } });
  const groupId = watch('group_id');
  const latest = collection.group_sessions?.[groupId];
  const selectedGroup = catalog.groups.find(group => group.id === groupId);
  if (stage === 'group') return <SectionCard density="compact" title="Road group" icon={ClipboardList}><View className="gap-3">
    {catalog.groups.length > 0 ? <>
    <Controller control={control} name="group_id" render={({ field, fieldState }) => <SelectWithLabel label="Road group" value={field.value} options={catalog.groups.map(group => ({ value: group.id, label: group.name }))}
      onValueChange={field.onChange} disabled={busy || isSubmitting} error={fieldState.error?.message} />} />
    {selectedGroup && <MetadataList items={[{ label: 'Surface', value: selectedGroup.defaults.surface }, { label: 'Slope', value: RC_SLOPES.find(option => option.value === selectedGroup.defaults.slope)?.label ?? selectedGroup.defaults.slope }]} />}
    <ActionButton density="compact" label="Continue to session" variant="primary" disabled={busy || isSubmitting} onPress={() => void handleSubmit(v => onSelectGroup(v.group_id))()} />
    </> : <Text className="font-sans text-body text-secondary-foreground">No road groups yet.</Text>}
    <ActionButton density="compact" label="Create road group" variant={catalog.groups.length ? 'secondary' : 'primary'} disabled={busy || isSubmitting} onPress={onNewGroup} />
  </View></SectionCard>;
  return <SectionCard density="compact" title="Session" icon={ClipboardList}><View className="gap-3">
    <Text className="font-sans text-body font-semibold text-foreground">{selectedGroup?.name ?? 'Group unavailable'}</Text>
    {latest ? <MetadataList items={[
      { label: 'Latest session', value: `S${String(latest.session.session_number).padStart(2, '0')}` },
      { label: 'Recordings', value: latest.session_has_recordings ? 'Available' : 'None yet' },
    ]} /> : <Text className="font-sans text-caption text-secondary-foreground">No session yet</Text>}
    <ActionButton density="compact" label={latest ? `Continue session ${String(latest.session.session_number).padStart(2, '0')}` : 'Create session'} variant="primary" disabled={busy || isSubmitting} onPress={() => void handleSubmit(v => onOpen(v.group_id))()} />
    {latest && <ActionButton density="compact" label="New session" disabled={busy || isSubmitting || !latest.session_has_recordings} onPress={() => onNewSession(groupId)} />}
    <ActionButton density="compact" label={selectedGroup?.preset_id === 'motorcycle_portrait_v1' ? 'Mixed Drive' : 'Drive Monitoring'} disabled={busy || isSubmitting || !groupId} onPress={() => void handleSubmit(v => onMonitoring(v.group_id))()} />
  </View></SectionCard>;
}

export function CollectionSetupForm({ collection, groupName, nextNumber, initialExercise, busy, checking, evidence, stillness, checkError, phonePower, onNotes, onCheck, onCancelCheck, onStart }: {
  collection: CollectionState; groupName: string; nextNumber: number; initialExercise?: ExerciseCode; busy: boolean; checking: boolean; evidence?: SetupEvidence | null;
  stillness?: NativeSetupProgress | null; checkError?: string | null; phonePower?: NativePhonePower;
  onNotes: () => void; onCheck: () => Promise<void>; onCancelCheck: () => Promise<void>; onStart: (code: ExerciseCode) => Promise<void>;
}) {
  const motorcycle = collection.session?.preset_id === 'motorcycle_portrait_v1';
  const exerciseCatalog = collectionCatalog(collection.session?.preset_id);
  const [references, setReferences] = useState(!collection.forward_reference_recorded), [confirmed, setConfirmed] = useState(false), [guide, setGuide] = useState<ExerciseProtocol | null>(null);
  const monitoring = initialExercise === 'MD';
  const repeatCode = initialExercise && exerciseCatalog.protocols.some(p => p.code === initialExercise) ? initialExercise : 'FSS';
  const { control, watch, setValue, handleSubmit } = useForm<{ protocol_code: ExerciseCode }>({ resolver: zodResolver(collectionExerciseFormSchema), defaultValues: { protocol_code: monitoring ? 'MD' : collection.forward_reference_recorded ? repeatCode : 'FR' } });
  const selectedCode = watch('protocol_code');
  const [exerciseCode, harshCode] = intensityPairs.find(pair => pair.some(code => code === selectedCode)) ?? [selectedCode, undefined];
  const protocol = exerciseCatalog.protocols.find(p => p.code === selectedCode)!;
  useEffect(() => { setConfirmed(false); }, [collection.mount?.id]);
  const session = collection.session, mount = collection.mount;
  if (!session || !mount) return null;
  const validEvidence = evidence?.mount_version_id === mount.id ? evidence : null;
  const checkSupported = stillness !== undefined;
  const measured = checkSupported && !checking && validEvidence?.result === 'inconclusive';
  const needsReference = protocol.recording_kind === 'maneuver_trial' && !collection.forward_reference_recorded;
  return <View className="gap-3">
    <View className="flex-row items-start gap-1">
      <View className="min-w-0 flex-1">
        <Text className="font-sans mb-1 text-body font-semibold text-foreground">{groupName}</Text>
        <MetadataList items={[
          { label: 'Active session', value: `S${String(session.session_number).padStart(2, '0')}` },
          { label: 'Mount', value: mount.mount_number },
        ]} />
      </View>
      <ResearchIconButton icon={Info} label="Research notes" onPress={onNotes} />
    </View>
    <SectionCard density="compact" title={monitoring ? motorcycle ? 'Mixed Drive' : 'Drive Monitoring' : `S${String(session.session_number).padStart(2, '0')}-${selectedCode}-R${String(nextNumber).padStart(3, '0')}`} icon={ClipboardList}>
      <View className="gap-3">
        {!collection.forward_reference_recorded && <Text className="font-sans text-caption text-warning">Capture a forward reference for this mount before a maneuver trial.</Text>}
        {!monitoring && <SelectWithLabel label="Purpose" options={[{ value: 'maneuver', label: 'Maneuver trial' }, { value: 'reference', label: 'Setup reference' }]} value={references ? 'reference' : 'maneuver'} disabled={busy || checking}
          onValueChange={value => { const next = value === 'reference'; setReferences(next); setValue('protocol_code', next ? 'FR' : 'FSS'); }} />}
        {!monitoring && <Controller control={control} name="protocol_code" render={({ field, fieldState }) => <SelectWithLabel label="Exercise" value={exerciseCode} onValueChange={field.onChange} disabled={busy || checking} error={fieldState.error?.message}
          options={exerciseCatalog.protocols.filter(p => (!motorcycle || p.code !== 'RSS') && p.code !== 'MD' && !intensityPairs.some(([, harsh]) => harsh === p.code) && (references ? p.recording_kind !== 'maneuver_trial' : p.recording_kind === 'maneuver_trial')).map(p => ({ value: p.code, label: p.label, description: p.code }))} />} />}
        {harshCode && <SelectWithLabel label="Planned intensity" value={selectedCode} disabled={busy || checking}
          options={[{ value: exerciseCode, label: 'Normal' }, { value: harshCode, label: 'Harsh attempt' }]}
          onValueChange={value => setValue('protocol_code', value === harshCode ? harshCode : exerciseCode)} />}
        <Pressable accessibilityRole="button" onPress={() => setGuide(protocol)} className="min-h-control flex-row items-center gap-2">
          <BookOpen size={18} color={themeColors.primary} /><Text className="font-sans text-body font-semibold text-primary">Protocol & course</Text>
        </Pressable>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: confirmed, disabled: busy || checking }} disabled={busy || checking}
          className="min-h-control flex-row items-center gap-3 border-t border-border py-3" onPress={() => setConfirmed(v => !v)}>
          <View className={`h-6 w-6 items-center justify-center rounded-md border ${confirmed ? 'border-primary bg-primary' : 'border-border bg-surface'}`}>{confirmed && <Check size={16} color={themeColors.surface} />}</View>
          <Text className="font-sans flex-1 text-body text-foreground">{motorcycle ? 'Holder locked, portrait tilt confirmed, motorcycle parked and engine off.' : 'Holder locked, top facing forward, and RC still.'}</Text>
        </Pressable>
        {checkSupported ? <View className="flex-row items-center gap-2 border-t border-border pt-2">
          <View className="min-w-0 flex-1"><CollectionStillness progress={stillness} measured={measured} error={checkError} /></View>
          {measured && <ResearchIconButton icon={RefreshCcw} label="Repeat setup check" disabled={busy || !confirmed} onPress={() => void onCheck()} />}
        </View> : <Text className="font-sans text-caption text-secondary-foreground">Install the updated mobile app to check stillness.</Text>}
        {phonePower?.battery_saver && <Text className="font-sans text-caption text-warning">Battery Saver is on.</Text>}
        {checkSupported && !checking && <Text className="font-sans text-caption text-secondary-foreground">{measured
          ? selectedCode === 'MD' && !motorcycle ? 'Saves motion locally and sends AI feature windows while locked.' + (Platform.OS === 'ios' ? ' Uses location for background recording; coordinates are not saved.' : '') : Platform.OS === 'ios' ? 'Records motion locally while locked. Uses location for background recording; coordinates are not saved.' : 'Records motion and phone diagnostics locally, including with the screen locked.'
          : 'Measures motion until the phone is steady for five seconds. Movement resets the timer.'}</Text>}
        {checking ? <ActionButton density="compact" label="Cancel check" disabled={busy} onPress={() => void onCancelCheck()} />
          : <ActionButton density="compact" label={measured ? selectedCode === 'MD' && !motorcycle ? 'Start monitoring' : 'Agree & start recording' : 'Agree & check setup'} variant="primary" disabled={!checkSupported || busy || !confirmed || needsReference}
            onPress={() => { if (measured) void handleSubmit(v => onStart(v.protocol_code))(); else void onCheck(); }} />}
      </View>
    </SectionCard>
    <ExerciseGuide motorcycle={motorcycle} protocol={guide} onClose={() => setGuide(null)} />
  </View>;
}
