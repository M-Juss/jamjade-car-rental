'use client';
import { useCallback, useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { BarChart3, BrainCircuit, Power } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog } from '@/components/ui/dialog';
import { FormDialogContent, FormDialogHeader, FormDialogFooter } from '@/components/common/forms/FormDialogLayout';
import { SelectWithLabel } from '@/components/common/forms/SelectWithLabel';
import { InputWithLabel } from '@/components/common/forms/InputWithLabel';
import { FormFieldError } from '@/components/common/forms/FormFieldError';
import { TablePagination } from '@/components/common/tables/TablePagination';
import { TableActionMenu } from '@/components/common/tables/TableActionMenu';
import { ManagementTable as Table, ManagementTableCell as TableCell, TableCard } from '@/components/common/tables/ManagementTable';
import { Table as ScoreTable, TableCell as ScoreCell, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { getRcModels, getRcModelEntries, getRcTrainingSources, getRcTrainingRecordings, trainRcModel, activateRcModel, type RcModelLibrary, type RcModelVersion, type RcTrainingSource } from '@/services/research/model-training.service';
import { trainRcModelSchema, type TrainRcModelValues } from '@/validations/research/model-training';
import { ApiError } from '@/services/http';
import { appToast } from '@/lib/toast';
import { formatReturnDateTime } from '@/services/booking/return-time';
import { ResearchState } from './ResearchState';
import { humanize } from '../recording-analysis';

const percent = (n: number) => `${(n * 100).toFixed(1)}%`;

const statusStyles: Record<string, string> = {
  activated: 'border-success-border bg-success-surface text-success',
  ready: 'border-border bg-background text-muted-foreground',
  queued: 'border-warning-border bg-warning-surface text-warning',
  running: 'border-warning-border bg-warning-surface text-warning',
  failed: 'border-destructive-border bg-destructive-surface text-destructive',
};

export type RcModelVersionsStatus = { loading: boolean; pending: boolean; trainingAvailable: boolean };

type RcModelVersionsProps = {
  refreshKey: number;
  trainOpen: boolean;
  onTrainOpenChange: (open: boolean) => void;
  onStatusChange: (status: RcModelVersionsStatus) => void;
};

// Page-level actions (Refresh, Train new version) live in the Model Explorer heading.
export function RcModelVersions({ refreshKey, trainOpen, onTrainOpenChange, onStatusChange }: RcModelVersionsProps) {
  const [library, setLibrary] = useState<RcModelLibrary | null>(null), [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState<RcModelVersion | 'baseline' | null>(null), [detail, setDetail] = useState<RcModelVersion | null>(null);
  const load = useCallback(async () => { try { setLibrary(await getRcModels()); setError(null); } catch (e) { setError(e); } }, []);
  useEffect(() => { const controller = new AbortController(); void getRcModels(controller.signal).then(value => { setLibrary(value); setError(null); }).catch(e => { if (!controller.signal.aborted) setError(e); }); return () => controller.abort(); }, [refreshKey]);
  const pending = Boolean(library?.versions.some(v => v.state === 'queued' || v.state === 'running'));
  useEffect(() => { onStatusChange({ loading: !library && !error, pending, trainingAvailable: Boolean(library?.training_available) }); }, [library, error, pending, onStatusChange]);
  useEffect(() => { if (!pending) return; const timer = setInterval(() => void load(), 3000); return () => clearInterval(timer); }, [load, pending]);
  if (!library || error) return <ResearchState loading={!error} error={error} subject="models" onRetry={() => void load()} />;
  const entries = getRcModelEntries(library);
  const activate = async () => {
    if (!target) return; setBusy(true);
    try { await activateRcModel(target === 'baseline' ? null : target.id, library.active.revision); setTarget(null); await load(); appToast.success('Model activated for future sessions.'); }
    catch (e) { appToast.error(e instanceof ApiError ? e.message : 'Unable to activate the model.'); }
    finally { setBusy(false); }
  };
  return <div className="space-y-4">
    {!library.training_available && <p role="status" className="text-sm text-muted-foreground">Training is unavailable on this server.</p>}
    <TableCard aria-label="RC model versions"><Table>
      <colgroup><col style={{ width: '30%' }} /><col style={{ width: '14%' }} /><col style={{ width: '14%' }} /><col style={{ width: '14%' }} /><col style={{ width: '20%' }} /><col style={{ width: '8%' }} /></colgroup>
      <TableHeader><TableRow><TableHead>Version</TableHead><TableHead>Status</TableHead><TableHead>Accuracy</TableHead><TableHead>Macro F1</TableHead><TableHead>Created</TableHead><TableHead className="text-right"><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
      <TableBody>{entries.map(entry => {
        const statusKey = entry.activated ? 'activated' : entry.version?.state ?? 'ready';
        const statusLabel = entry.activated ? 'Active' : entry.version ? humanize(entry.version.state) : 'Ready';
        const canActivate = !entry.activated && (!entry.version || entry.version.state === 'ready');
        return <TableRow key={entry.id}>
          <TableCell data-label="Version" className="align-top">
            <div className="font-semibold text-foreground">{entry.name}</div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {entry.recording_count !== null ? `${entry.recording_count} recordings` : 'Recordings unavailable'}
              {entry.version ? '' : ' · Built-in'}
            </div>
            {Boolean(entry.version?.training_source?.inherited_recording_count) && <p className="mt-0.5 text-xs text-muted-foreground">From {entry.version?.training_source?.model_name} · {entry.version?.training_source?.additional_recording_count} added</p>}
            {entry.version?.error && <p role="alert" className="mt-1 text-xs text-destructive">{entry.version.error}</p>}
          </TableCell>
          <TableCell data-label="Status"><Badge variant="outline" className={statusStyles[statusKey] ?? statusStyles.ready}>{statusLabel}</Badge></TableCell>
          <TableCell data-label="Accuracy" className="tabular-nums">{entry.score ? percent(entry.score.accuracy) : <span className="text-muted-foreground">—</span>}</TableCell>
          <TableCell data-label="Macro F1">
            {entry.score ? <><div className="tabular-nums">{percent(entry.score.macroF1)}</div><div className="text-xs text-muted-foreground">{entry.score.method}</div></> : <span className="text-muted-foreground">{entry.version && entry.version.state !== 'ready' && entry.version.state !== 'failed' ? 'Training…' : '—'}</span>}
          </TableCell>
          <TableCell data-label="Created" className="text-sm text-muted-foreground">{entry.version ? formatReturnDateTime(entry.version.created_at) : 'Installed model'}</TableCell>
          <TableCell data-label="Actions" className="text-right">
            <TableActionMenu label={`Open actions for ${entry.name}`} items={[
              ...(entry.version ? [{ label: 'View results', icon: <BarChart3 size={13} className="mr-2" />, disabled: !entry.version.metrics, onClick: () => setDetail(entry.version) }] : []),
              { label: entry.activated ? 'Currently active' : 'Activate', icon: <Power size={13} className="mr-2" />, variant: 'success' as const, disabled: !canActivate, onClick: () => setTarget(entry.version ?? 'baseline') },
            ]} />
          </TableCell>
        </TableRow>;
      })}</TableBody>
    </Table></TableCard>
    <p className="text-xs text-muted-foreground">The baseline is scored on reserved recordings it never saw; trained versions use session-grouped cross-validation. The two methods are not directly comparable.</p>
    <TrainRcModelDialog open={trainOpen} onOpenChange={onTrainOpenChange} onSaved={load} />
    <AlertDialog open={Boolean(target)} onOpenChange={v => { if (!v && !busy) setTarget(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{target === 'baseline' ? 'Restore RC baseline?' : `Activate ${target?.name ?? 'model'}?`}</AlertDialogTitle>
      <AlertDialogDescription>Future RC monitoring sessions will use this model. Existing sessions and reports keep their original version.</AlertDialogDescription></AlertDialogHeader>
      {target && target !== 'baseline' && target.metrics && <div className="flex flex-wrap gap-4 text-sm"><span>Validation F1 <strong>{percent(target.metrics.validation.macro_f1_fixed_seven_classes)}</strong></span><span>{target.metrics.validation.group_count} RC sessions</span></div>}
      <AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={e => { e.preventDefault(); void activate(); }}>{busy ? 'Activating…' : 'Activate'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <Dialog open={Boolean(detail)} onOpenChange={v => { if (!v) setDetail(null); }}><FormDialogContent className="sm:max-w-2xl"><FormDialogHeader title={detail?.name ?? 'Validation results'} icon={BrainCircuit} onClose={() => setDetail(null)} closeLabel="Close results" />
      {detail?.metrics && <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4"><p className="text-sm text-muted-foreground">Session-grouped cross-validation across {detail.metrics.validation.group_count} RC sessions and {detail.metrics.examples} labeled intervals.</p>
        <div className="flex flex-wrap gap-6 text-sm"><span>Accuracy <strong>{percent(detail.metrics.validation.accuracy)}</strong></span><span>Macro F1 <strong>{percent(detail.metrics.validation.macro_f1_fixed_seven_classes)}</strong></span></div>
        <ScoreTable><TableHeader><TableRow><TableHead>Maneuver</TableHead><TableHead>Precision</TableHead><TableHead>Recall</TableHead><TableHead>F1</TableHead></TableRow></TableHeader><TableBody>{Object.entries(detail.metrics.validation.per_class).map(([label, scores]) => <TableRow key={label}><ScoreCell className="whitespace-normal">{humanize(label)}</ScoreCell><ScoreCell>{percent(scores.precision)}</ScoreCell><ScoreCell>{percent(scores.recall)}</ScoreCell><ScoreCell>{percent(scores.f1)}</ScoreCell></TableRow>)}</TableBody></ScoreTable>
      </div>}<FormDialogFooter><Button variant="outline" onClick={() => setDetail(null)}>Close</Button></FormDialogFooter>
    </FormDialogContent></Dialog>
  </div>;
}

function TrainRcModelDialog({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (v: boolean) => void; onSaved: () => Promise<void> }) {
  const [page, setPage] = useState(1);
  const [sources, setSources] = useState<RcTrainingSource[] | null>(null);
  const [sourcesError, setSourcesError] = useState<unknown>(null);
  const [sourcesRevision, setSourcesRevision] = useState(0);
  const [result, setResult] = useState<(Awaited<ReturnType<typeof getRcTrainingRecordings>> & { sourceId: string }) | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const { control, register, handleSubmit, setValue, setError: setFieldError, clearErrors, reset, formState: { errors, isSubmitting } } = useForm<TrainRcModelValues>({
    resolver: zodResolver(trainRcModelSchema), defaultValues: { name: '', base_model_id: '', recording_ids: [], approved: false },
  });
  const selected = useWatch({ control, name: 'recording_ids' });
  const sourceId = useWatch({ control, name: 'base_model_id' });
  const source = sources?.find(item => item.id === sourceId);
  const currentResult = result?.sourceId === sourceId && result.page === page ? result : null;
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void getRcTrainingSources(controller.signal).then(value => { setSources(value); setSourcesError(null); })
      .catch(e => { if (!controller.signal.aborted) setSourcesError(e); });
    return () => controller.abort();
  }, [open, sourcesRevision]);
  useEffect(() => {
    if (!open || !sourceId) return;
    const controller = new AbortController();
    void getRcTrainingRecordings(page, sourceId, controller.signal).then(value => { setResult({ ...value, sourceId }); setError(null); })
      .catch(e => { if (!controller.signal.aborted) setError(e); });
    return () => controller.abort();
  }, [open, sourceId, page, revision]);
  const changeSource = (value: string) => {
    setValue('base_model_id', value, { shouldDirty: true, shouldValidate: true });
    setValue('recording_ids', []); setValue('approved', false); clearErrors(['recording_ids', 'approved']);
    setPage(1); setResult(null); setError(null);
  };
  const submit = handleSubmit(async values => {
    try { await trainRcModel(values); appToast.success('Training queued.'); reset(); setPage(1); setResult(null); onOpenChange(false); await onSaved(); }
    catch (e) {
      if (e instanceof ApiError && e.status === 422) {
        for (const [field, messages] of Object.entries(e.errors ?? {})) {
          const key = field.startsWith('recording_ids') ? 'recording_ids' : field;
          if (key === 'name' || key === 'base_model_id' || key === 'recording_ids' || key === 'approved') setFieldError(key, { message: messages[0] });
        }
      }
      appToast.error(e instanceof ApiError ? e.message : 'Unable to queue training.');
    }
  }, () => appToast.error('Review the highlighted fields.'));
  return <Dialog open={open} onOpenChange={v => { if (!isSubmitting) onOpenChange(v); }}>
    <FormDialogContent className="sm:max-w-3xl">
      <FormDialogHeader title="Train RC model" icon={BrainCircuit} onClose={() => { if (!isSubmitting) onOpenChange(false); }} closeLabel="Close training" closeDisabled={isSubmitting} />
      <form onSubmit={submit} className="contents">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <InputWithLabel id="rc-model-name" label="Version name" required error={errors.name?.message} disabled={isSubmitting} {...register('name')} />
          {sourcesError || !sources ? <ResearchState subject="models" loading={!sourcesError} error={sourcesError} onRetry={() => { setSourcesError(null); setSourcesRevision(v => v + 1); }} /> : <>
            <SelectWithLabel id="rc-model-base" label="Use recordings from" required value={sourceId} placeholder="Select a model" disabled={isSubmitting}
              options={sources.map(item => ({ value: item.id, label: item.name, disabled: !item.available,
                description: item.available ? `${item.recording_count} recordings${item.created_at ? ` · ${formatReturnDateTime(item.created_at)}` : ''}` : item.reason ?? 'Saved training data unavailable' }))}
              error={errors.base_model_id?.message} onValueChange={changeSource} />
            {!sources.some(item => item.available) && <p role="status" className="text-sm text-muted-foreground">The saved training data must be restored before creating a new version.</p>}
          </>}
          {source?.available && <>
            <p className="text-sm text-muted-foreground">{source.id === 'new' ? 'Include at least three sessions, with each class in at least two sessions.' : `${source.recording_count} recordings from ${source.name} included automatically.`}</p>
            <div className="space-y-3">
              <p className="text-sm font-medium">Add recordings</p>
              {error || !currentResult ? <ResearchState loading={!error} error={error} onRetry={() => { setError(null); setRevision(v => v + 1); }} /> : <>
                <div className="divide-y divide-border rounded-xl border border-border">
                  {currentResult.records.length ? currentResult.records.map(record => <label key={record.id} className="flex min-h-14 cursor-pointer items-center gap-3 p-3">
                    <Checkbox disabled={isSubmitting} checked={selected.includes(record.id)} onCheckedChange={v => {
                      setValue('recording_ids', v === true ? [...selected, record.id] : selected.filter(id => id !== record.id), { shouldDirty: true, shouldValidate: true });
                      setValue('approved', false);
                    }} />
                    <span className="min-w-0 text-sm">{record.display_code ?? record.name}</span>
                  </label>) : <p className="p-6 text-center text-sm text-muted-foreground">No additional reviewed recordings.</p>}
                </div>
                <TablePagination page={currentResult.page} lastPage={currentResult.lastPage} total={currentResult.total} onPageChange={value => { setPage(value); setError(null); }} disabled={isSubmitting} />
              </>}
            </div>
            <FormFieldError message={errors.recording_ids?.message} />
            <Controller control={control} name="approved" render={({ field }) => <label className="flex min-h-11 items-center gap-3 text-sm">
              <Checkbox checked={field.value} disabled={isSubmitting || selected.length === 0} onCheckedChange={v => field.onChange(v === true)} />
              Use {(source.recording_count ?? 0) + selected.length} recordings for this version ({selected.length} added).
            </label>} />
            <FormFieldError message={errors.approved?.message} />
          </>}
        </div>
        <FormDialogFooter>
          <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" disabled={isSubmitting || !source?.available || selected.length === 0}>{isSubmitting ? 'Queuing…' : 'Train new version'}</Button>
        </FormDialogFooter>
      </form>
    </FormDialogContent>
  </Dialog>;
}
