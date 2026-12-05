'use client';
import { useCallback, useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, RefreshCcw, BrainCircuit } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog } from '@/components/ui/dialog';
import { FormDialogContent, FormDialogHeader, FormDialogFooter } from '@/components/common/forms/FormDialogLayout';
import { InputWithLabel } from '@/components/common/forms/InputWithLabel';
import { FormFieldError } from '@/components/common/forms/FormFieldError';
import { TablePagination } from '@/components/common/tables/TablePagination';
import { ManagementTable as Table, ManagementTableCell as TableCell, TableCard } from '@/components/common/tables/ManagementTable';
import { Table as ScoreTable, TableCell as ScoreCell, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { getRcModels, getRcTrainingRecordings, trainRcModel, activateRcModel, type RcModelLibrary, type RcModelVersion } from '@/services/research/model-training.service';
import { trainRcModelSchema, type TrainRcModelValues } from '@/validations/research/model-training';
import { ApiError } from '@/services/http';
import { appToast } from '@/lib/toast';
import { formatReturnDateTime } from '@/services/booking/return-time';
import { ResearchState } from './ResearchState';
import { humanize } from '../recording-analysis';

const percent = (n: number) => `${(n * 100).toFixed(1)}%`;
export function RcModelVersions() {
  const [library, setLibrary] = useState<RcModelLibrary | null>(null), [error, setError] = useState<unknown>(null);
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [target, setTarget] = useState<RcModelVersion | 'baseline' | null>(null), [detail, setDetail] = useState<RcModelVersion | null>(null);
  const load = useCallback(async () => { try { setLibrary(await getRcModels()); setError(null); } catch (e) { setError(e); } }, []);
  useEffect(() => { const controller = new AbortController(); void getRcModels(controller.signal).then(setLibrary).catch(e => { if (!controller.signal.aborted) setError(e); }); return () => controller.abort(); }, []);
  const pending = library?.versions.some(v => v.state === 'queued' || v.state === 'running');
  useEffect(() => { if (!pending) return; const timer = setInterval(() => void load(), 3000); return () => clearInterval(timer); }, [load, pending]);
  if (!library || error) return <ResearchState loading={!error} error={error} subject="models" onRetry={() => void load()} />;
  const activate = async () => {
    if (!target) return; setBusy(true);
    try { await activateRcModel(target === 'baseline' ? null : target.id, library.active.revision); setTarget(null); await load(); appToast.success('Model activated for future sessions.'); }
    catch (e) { appToast.error(e instanceof ApiError ? e.message : 'Unable to activate the model.'); }
    finally { setBusy(false); }
  };
  return <div className="space-y-4">
    <Card><CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3"><div className="space-y-1"><CardTitle>RC models</CardTitle><p className="text-sm text-muted-foreground">Active: {library.active.name}</p></div>
      <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => void load()} aria-label="Refresh models"><RefreshCcw /></Button>
      {library.active.version_id && <Button variant="outline" onClick={() => setTarget('baseline')}>Restore baseline</Button>}
      <Button disabled={pending || !library.training_available} onClick={() => setOpen(true)}><Plus />Train new version</Button></div></CardHeader>
      {!library.training_available && <CardContent><p role="status" className="text-sm text-muted-foreground">Training is unavailable on this server.</p></CardContent>}
    </Card>
    <TableCard><Table><TableHeader><TableRow><TableHead>Version</TableHead><TableHead>Status</TableHead><TableHead>Validation F1</TableHead><TableHead>Created</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
      <TableBody>{library.versions.length ? library.versions.map(v => <TableRow key={v.id}>
        <TableCell data-label="Version"><div className="font-medium">{v.name}</div><div className="text-xs text-muted-foreground">{v.recording_count} recordings</div>{v.error && <p role="alert" className="text-sm text-destructive">{v.error}</p>}</TableCell>
        <TableCell data-label="Status"><Badge variant="outline">{library.active.version_id === v.id ? 'Active' : humanize(v.state)}</Badge></TableCell>
        <TableCell data-label="Validation F1">{v.metrics ? percent(v.metrics.validation.macro_f1_fixed_seven_classes) : '—'}</TableCell>
        <TableCell data-label="Created">{formatReturnDateTime(v.created_at)}</TableCell>
        <TableCell data-label="Actions"><div className="flex flex-wrap justify-end gap-2"><Button size="sm" variant="outline" disabled={!v.metrics} onClick={() => setDetail(v)}>Results</Button>
          <Button size="sm" disabled={v.state !== 'ready' || library.active.version_id === v.id} onClick={() => setTarget(v)}>Activate</Button></div></TableCell>
      </TableRow>) : <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">No trained versions yet.</TableCell></TableRow>}</TableBody>
    </Table></TableCard>
    <TrainRcModelDialog open={open} onOpenChange={setOpen} onSaved={load} />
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
  const [page, setPage] = useState(1), [result, setResult] = useState<Awaited<ReturnType<typeof getRcTrainingRecordings>> | null>(null), [error, setError] = useState<unknown>(null);
  const { control, register, handleSubmit, setValue, setError: setFieldError, reset, formState: { errors, isSubmitting } } = useForm<TrainRcModelValues>({ resolver: zodResolver(trainRcModelSchema), defaultValues: { name: '', recording_ids: [], approved: false } });
  const selected = useWatch({ control, name: 'recording_ids' });
  useEffect(() => { if (!open) return; const controller = new AbortController(); void getRcTrainingRecordings(page, controller.signal).then(value => { setResult(value); setError(null); }).catch(e => { if (!controller.signal.aborted) setError(e); }); return () => controller.abort(); }, [open, page]);
  const submit = handleSubmit(async values => {
    try { await trainRcModel(values); appToast.success('Training queued.'); reset(); onOpenChange(false); await onSaved(); }
    catch (e) {
      if (e instanceof ApiError && e.status === 422) { for (const [field, messages] of Object.entries(e.errors ?? {})) { const key = field.startsWith('recording_ids') ? 'recording_ids' : field; if (key === 'name' || key === 'recording_ids' || key === 'approved') setFieldError(key, { message: messages[0] }); } appToast.error(e.message); }
      else appToast.error(e instanceof ApiError ? e.message : 'Unable to queue training.');
    }
  }, () => appToast.error('Review the highlighted fields.'));
  return <Dialog open={open} onOpenChange={v => { if (!isSubmitting) onOpenChange(v); }}><FormDialogContent className="sm:max-w-3xl"><FormDialogHeader title="Train RC model" icon={BrainCircuit} onClose={() => { if (!isSubmitting) onOpenChange(false); }} closeLabel="Close training" closeDisabled={isSubmitting} />
    <form onSubmit={submit} className="contents"><div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4"><InputWithLabel id="rc-model-name" label="Version name" required error={errors.name?.message} {...register('name')} />
      <p className="text-sm text-muted-foreground">Select the full RC training set from at least three sessions, with each of the seven classes in at least two sessions.</p>
      {error || !result ? <ResearchState loading={!error} error={error} onRetry={() => { setError(null); void getRcTrainingRecordings(page).then(setResult).catch(setError); }} /> : <>
        <div className="divide-y divide-border rounded-xl border border-border">{result.records.length ? result.records.map(record => <label key={record.id} className="flex min-h-14 cursor-pointer items-center gap-3 p-3">
          <Checkbox disabled={isSubmitting} checked={selected.includes(record.id)} onCheckedChange={v => setValue('recording_ids', v ? [...selected, record.id] : selected.filter(id => id !== record.id), { shouldValidate: true })} />
          <span className="min-w-0 text-sm">{record.display_code ?? record.name}</span></label>) : <p className="p-6 text-center text-sm text-muted-foreground">No eligible reviewed recordings.</p>}</div>
        <TablePagination page={result.page} lastPage={result.lastPage} total={result.total} onPageChange={setPage} disabled={isSubmitting} />
      </>}
      <FormFieldError message={errors.recording_ids?.message} />
      <Controller control={control} name="approved" render={({ field }) => <label className="flex min-h-11 items-center gap-3 text-sm"><Checkbox checked={field.value} onCheckedChange={v => field.onChange(v === true)} />Use these {selected.length} reviewed recordings for training.</label>} />
      <FormFieldError message={errors.approved?.message} />
    </div><FormDialogFooter><Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Queuing…' : 'Train new version'}</Button></FormDialogFooter></form>
  </FormDialogContent></Dialog>;
}
