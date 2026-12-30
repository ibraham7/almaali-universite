import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useState } from 'react';
import { Box, Button, Card, LinearProgress, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useConfirm } from '../../components/useConfirm';
import { call, useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { showDay } from '../central/centralPeriod';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, Export, FormDialog, Note, Pick, Tag, type Field } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { DocChips, DocDialog, Due, UploadButton } from './QualityParts';
import { ACTION_STATE, FINDING_KIND, findPeople, pairs, SEVERITY, unitPairs, uploadDoc, type Action, type Finding, type Options } from './qualityApi';

export default function ImproveTab({ o }: { o: Options }) {
  const [f, setF] = useState({ unit: '', status: 'OPEN', severity: '' }); const { data, err, reload } = useApi<Finding[]>(`/quality/findings${query(f)}`); const [form, setForm] = useState(false); const manage = o.keys.includes('quality.improvement.manage');
  return (
    <Block title={tr('notesGapsAndImprovementPlans')} action={<>{manage && <Button size="small" variant="contained" onClick={() => setForm(true)}>{tr('newNote')}</Button>}<Export title={tr('improvementPlans')} heads={[tr('number'), tr('unit'), tr('note'), tr('severity'), tr('action'), tr('responsible'), tr('date2'), tr('status'), tr('completion')]} rows={() => (data ?? []).flatMap((x) => (x.actions.length ? x.actions : [null]).map((a) => [x.number, x.unit, x.title, SEVERITY[x.severity][0], a?.title ?? tr('noPlan'), a?.owner ?? '', a ? showDay(a.dueOn) : '', a ? ACTION_STATE[a.status][0] : '', a?.progress ?? '']))} /></>}>
      <Bar><Pick label={tr('unit')} value={f.unit} onChange={(unit) => setF({ ...f, unit })} options={unitPairs(o, true)} /><Pick label={tr('status')} value={f.status} onChange={(status) => setF({ ...f, status })} options={[['OPEN', tr('open2')], ['CLOSED', tr('closed4')]]} /><Pick label={tr('severity')} value={f.severity} onChange={(severity) => setF({ ...f, severity })} options={pairs(SEVERITY)} /></Bar>
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}{data && <FindingList rows={data} reload={reload} empty={tr('thereAreNoNotesWithThis')} />}
      {form && <FormDialog title={tr('newNote')} fields={[{ key: 'unitId', label: tr('unit'), type: 'select', options: unitPairs(o), none: null }, ...FINDING]} initial={{ kind: 'OBSERVATION', severity: 'MEDIUM' }} onClose={() => setForm(false)} onSave={async (v) => { await call('post', '/quality/findings', v); reload(); }} />}
    </Block>
  );
}
const FINDING: Field[] = [{ key: 'kind', label: tr('type'), type: 'select', options: pairs(FINDING_KIND), none: null }, { key: 'severity', label: tr('severity'), type: 'select', options: pairs(SEVERITY), none: null }, { key: 'title', label: tr('title'), full: true }, { key: 'description', label: tr('details'), type: 'area' }];

type Form = { what: 'finding' | 'close'; f: Finding } | { what: 'action'; f: Finding; a?: Action } | { what: 'progress' | 'done' | 'verify'; a: Action };
// قائمة مشتركة بين المكتب وصفحة الوحدة. كل زر يظهر لمن يملكه.
export function FindingList({ rows, reload, empty }: { rows: Finding[]; reload: () => void; empty: string }) {
  const fb = useFeedback(); const { sure, node: question } = useConfirm(); const [form, setForm] = useState<Form | null>(null); const [doc, setDoc] = useState<string | null>(null); const close = () => setForm(null); const send = (path: string, method: 'post' | 'put' = 'post', extra?: object) => async (v: Record<string, unknown>) => { await call(method, `/quality/${path}`, { ...v, ...extra }); reload(); };
  const drop = async (a: Action) => { if ((await sure({ title: tr('deleteTheAction', { title: a.title }), label: tc('delete'), danger: true })) && (await fb.run(() => call('delete', `/quality/actions/${a.id}`), tr('theActionWasDeleted')))) reload(); };
  return (
    <>
      {fb.node}{question}{!rows.length && <Note>{empty}</Note>}
      {rows.map((f) => (
        <Card key={f.id} variant="outlined" sx={{ p: 1.5, display: 'grid', gap: 1.25, gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <Bar><Box sx={{ flex: 1, minWidth: 200 }}><Typography sx={{ fontWeight: 800, fontSize: 14.5 }}>{f.title}</Typography><Note>{f.number} — {FINDING_KIND[f.kind]} — {tTerm(f.unit)} — {showDay(f.on)}{f.status === 'CLOSED' ? ` ${tr('closed5', { closedOn: showDay(f.closedOn) })}` : ''}</Note></Box><Tag of={f.severity} map={SEVERITY} />
            {f.can.plan && <Button size="small" variant="outlined" onClick={() => setForm({ what: 'action', f })}>{tr('addAnAction')}</Button>}{f.can.edit && <Button size="small" onClick={() => setForm({ what: 'finding', f })}>{tr('edit')}</Button>}{f.can.close && <Button size="small" onClick={() => setForm({ what: 'close', f })}>{tc('close')}</Button>}</Bar>
          {f.description && <Typography sx={{ fontSize: 13.5, whiteSpace: 'pre-wrap' }}>{f.description}</Typography>}{!f.actions.length && f.status === 'OPEN' && <Note>{tr('noImprovementPlanHasBeenSet')}</Note>}
          {f.actions.map((a) => <Box key={a.id} sx={{ p: 1.25, borderRadius: 2, bgcolor: '#F6F8FB', border: `1px solid ${C.border}`, display: 'grid', gap: 0.75, gridTemplateColumns: 'minmax(0, 1fr)' }}>
            <Bar><Typography sx={{ fontWeight: 700, fontSize: 14, flex: 1, minWidth: 180 }}>{a.title}</Typography><Tag of={a.status} map={ACTION_STATE} /></Bar>
            <Note>{tr('responsibleDate', { v0: a.owner ?? '—' })} <Due day={a.dueOn} late={a.late} />{a.doneOn ? ` ${tr('completed3', { doneOn: showDay(a.doneOn) })}` : ''}</Note>
            {['PLANNED', 'IN_PROGRESS'].includes(a.status) && <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><LinearProgress aria-label={tr('completionRate')} variant="determinate" value={a.progress} sx={{ flex: 1, height: 7, borderRadius: 4 }} /><Note>{a.progress}%</Note></Box>}
            {a.result && <Note>{tr('result2', { result: a.result })}</Note>}{a.verifyNote && <Note>{tr('verifiedOn', { verifiedBy: a.verifiedBy, verifiedOn: showDay(a.verifiedOn), verifyNote: a.verifyNote })}</Note>}
            <Bar><DocChips docs={a.docs} onOpen={setDoc} />{a.can.progress && <><Button size="small" variant="outlined" onClick={() => setForm({ what: 'progress', a })}>{tr('updateTheProgress')}</Button><Button size="small" variant="contained" onClick={() => setForm({ what: 'done', a })}>{tr('carriedOut')}</Button><UploadButton label={tr('attachADocument')} onFile={async (x) => { if (await fb.run(() => uploadDoc('/quality/documents', x, { actionId: a.id, title: x.name.replace(/\.[^.]*$/, '') }), tr('theDocumentWasAttached'))) reload(); }} /></>}{a.can.edit && <><Button size="small" onClick={() => setForm({ what: 'action', f, a })}>{tr('edit')}</Button>{a.status === 'PLANNED' && <Button size="small" color="error" onClick={() => void drop(a)}>{tc('delete')}</Button>}</>}{a.can.verify && <Button size="small" variant="contained" onClick={() => setForm({ what: 'verify', a })}>{tr('verifyTheEffect')}</Button>}</Bar>
          </Box>)}
        </Card>
      ))}
      {form?.what === 'finding' && <FormDialog title={tr('editTheNote')} fields={FINDING} initial={{ ...form.f }} onClose={close} onSave={send(`findings/${form.f.id}`, 'put')} />}
      {form?.what === 'close' && <FormDialog title={tr('closeTheNote')} fields={[{ key: 'note', label: tr('closingReason'), type: 'area' }]} initial={{}} saveLabel={tc('close')} onClose={close} onSave={send(`findings/${form.f.id}/close`)} />}
      {form?.what === 'action' && <FormDialog title={form.a ? tr('editTheAction') : tr('newImprovementAction')} note={form.f.title} fields={[{ key: 'title', label: tr('action'), type: 'area' }, { key: 'ownerId', label: tr('personResponsible'), type: 'find', find: findPeople }, { key: 'dueOn', label: tr('completionDate'), type: 'date' }]} initial={{ title: form.a?.title, ownerId: form.a?.ownerId, ownerIdName: form.a?.owner, dueOn: form.a?.dueOn }} onClose={close} onSave={send(`findings/${form.f.id}/actions${form.a ? `/${form.a.id}` : ''}`, form.a ? 'put' : 'post')} />}
      {form?.what === 'progress' && <FormDialog title={tr('updateTheProgress')} note={form.a.title} fields={[{ key: 'progress', label: tr('completionRate2'), type: 'number' }, { key: 'result', label: tr('whatHasBeenDoneSoFar'), type: 'area' }]} initial={{ progress: form.a.progress, result: form.a.result }} onClose={close} onSave={send(`actions/${form.a.id}/progress`)} />}
      {form?.what === 'done' && <FormDialog title={tr('carriedOut')} note={tr('theQualityOfficeVerifiesTheEffect')} fields={[{ key: 'result', label: tr('implementationResult'), type: 'area' }]} initial={{ result: form.a.result }} saveLabel={tr('sendForVerification')} onClose={close} onSave={send(`actions/${form.a.id}/progress`, 'post', { done: true })} />}
      {form?.what === 'verify' && <FormDialog title={tr('verifyTheEffect')} note={form.a.result ? tr('implementationResult2', { result: form.a.result }) : form.a.title} fields={[{ key: 'effective', label: tr('result'), type: 'select', none: null, options: [['yes', tr('effectiveTheNoteWasResolved')], ['no', tr('notEffectiveAnotherActionIsNeeded')]] }, { key: 'note', label: tr('howDidYouVerifyIt'), type: 'area' }]} initial={{}} onClose={close} onSave={async (v) => { if (!v.effective) throw new Error(tr('chooseTheResult')); await send(`actions/${form.a.id}/verify`)({ note: v.note, effective: v.effective === 'yes' }); }} />}
      {doc && <DocDialog id={doc} onClose={() => setDoc(null)} onChanged={reload} />}
    </>
  );
}
