import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useState } from 'react';
import { Box, Button, Card, Chip, TextField, Typography } from '@mui/material';
import MenuItem from '@mui/material/MenuItem';
import Alert from '../../components/FeedbackAlert';
import { useConfirm, type Question } from '../../components/useConfirm';
import { call, useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { PALETTE } from '../central/centralLabels';
import { Tile, Tiles } from '../central/CentralParts';
import { showDay } from '../central/centralPeriod';
import { Bar, Block, Busy, FormDialog, Info, Note, Tag, type Field } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { DocChips, DocDialog, Due, UploadButton } from './QualityParts';
import { pct, RATING, RATINGS, STATE, uploadDoc, val, type Assessment, type Item } from './qualityApi';

interface Ask { title: string; note?: string; fields: Field[]; path: string; body?: Record<string, unknown>; ok: string; label: string }
const NO_APPROVER = tr('noOneCanApproveAssessmentsAt');
// أعاده المكتب وعليه ملاحظة أو تقدير غير مكتمل.
const flagged = (i: Item) => Boolean(i.reviewNote) || ['PARTIAL', 'NOT_MET'].includes(i.rating ?? '');
type Edit = Partial<Pick<Item, 'text' | 'selfRating' | 'rating' | 'reviewNote'>>;

// تقييم وحدة واحدة: يعرض لكل طرف ما يخصه من الاستكمال أو المراجعة أو الاعتماد.
export default function AssessmentView({ id, onBack, backLabel }: { id: string; onBack: () => void; backLabel: string }) {
  const { data: d, err, reload } = useApi<Assessment>(`/quality/assessments/${id}`); const fb = useFeedback(); const { sure, node: question } = useConfirm(); const [edits, setEdits] = useState<Record<string, Edit>>({}); const [ask, setAsk] = useState<Ask | null>(null); const [doc, setDoc] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [only, setOnly] = useState(false);
  if (err && !d) return <Block><Alert inline severity="error">{err}</Alert><Box><Button onClick={onBack}>{backLabel}</Button></Box></Block>; if (!d) return <Busy />;
  const cur = (i: Item) => ({ ...i, ...edits[i.id] }); const set = (k: string, e: Edit) => setEdits((o) => ({ ...o, [k]: { ...o[k], ...e } })); const dirty = Object.keys(edits).length > 0;
  const save = () => { const rows = d.items.filter((i) => edits[i.id]).map(cur); return d.can.edit ? call('put', `/quality/assessments/${id}/answers`, { answers: rows.map((i) => ({ requirementId: i.id, text: i.text, selfRating: i.selfRating })) }) : call('put', `/quality/assessments/${id}/ratings`, { ratings: rows.map((i) => ({ requirementId: i.id, rating: i.rating, reviewNote: i.reviewNote })) }); };
  // كل إجراء يحفظ ما كُتب قبله.
  const act = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); const done = await fb.run(async () => { if (dirty) await save(); setEdits({}); await fn(); }, ok); setBusy(false); reload(); return done; };
  // يفحص الخادم النواقص أولاً (check)، ولا يُسأل المستخدم عن التأكيد إلا إن كان الإرسال ممكناً.
  const go = async (path: string, ok: string, q: Question, body: Record<string, unknown> = {}, check = true) => {
    const url = `/quality/assessments/${id}/${path}`; let approvers: number | undefined;
    if (check) { setBusy(true); const passed = await fb.run(async () => { if (dirty) { await save(); setEdits({}); } approvers = (await call<{ approvers?: number }>('post', url, { ...body, check: true })).approvers; }); setBusy(false); if (dirty || !passed) reload(); if (!passed) return; }
    if (await sure(approvers === 0 ? { ...q, text: `${q.text ?? ''} ${NO_APPROVER}`.trim() } : q)) void act(() => call('post', url, body), ok);
  };
  const back = async () => { if (!dirty || (await sure({ title: tr('leaveWithoutSaving'), text: tr('youHaveNotSavedWhatYou'), label: tr('leaveWithoutSaving2'), danger: true }))) onBack(); };
  const upload = (i: Item) => async (f: File) => { if (await fb.run(async () => { if (dirty) { await save(); setEdits({}); } await uploadDoc('/quality/documents', f, { assessmentId: id, requirementId: i.id, title: f.name.replace(/\.[^.]*$/, '') }); }, tr('theEvidenceWasAttached'))) reload(); };
  const ready = d.items.filter((i) => !i.missing).length; const rated = d.items.filter((i) => cur(i).rating).length; const fixing = d.can.edit && d.status === 'RETURNED'; const todo = (i: Item) => Boolean(i.missing) || (fixing && flagged(i)); const shown = only ? d.items.filter((i) => (d.can.rate ? !cur(i).rating : todo(i))) : d.items; const groups = [...new Set(shown.map((i) => `${i.standard} › ${i.axis}`))]; const review = d.can.rate || ['REVIEWED', 'APPROVED'].includes(d.status) || d.items.some((i) => i.rating || i.reviewNote);
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{question}
      <Block title={`${tTerm(d.unit)} — ${d.cycle.title}`} action={<Button size="small" onClick={() => void back()}>{backLabel}</Button>}>
        <Bar><Tag of={d.status} map={STATE} />{d.cycle.status === 'CLOSED' && <Chip size="small" label={tr('theCycleIsClosed')} />}<Note>{d.cycle.number}</Note></Bar>
        <Info items={[[tr('deadline'), <Due key="d" day={d.dueOn} late={d.late} />], [tr('assessmentPeriod'), tr('to', { periodFrom: showDay(d.cycle.periodFrom), periodTo: showDay(d.cycle.periodTo) })], [tr('qualityOfficer'), d.officer], [tr('unitManager'), d.manager], [tr('completed'), tr('of', { ready, items: d.items.length })], [tr('reviewedBy'), d.reviewedBy && `${d.reviewedBy} — ${showDay(d.reviewedOn)}`], [tr('approvedBy'), d.approvedBy && `${d.approvedBy} — ${showDay(d.approvedOn)}`], [d.status === 'APPROVED' ? tr('result') : tr('initialResult'), pct(d.score ?? d.draftScore)]]} />
        {d.note && ['OPEN', 'RETURNED'].includes(d.status) && <Alert inline severity="warning">{tr('returnReason', { note: d.note })}</Alert>}
        {d.noApprover && <Alert inline severity="warning">{NO_APPROVER}</Alert>}
        {d.can.ownReview && <Alert inline severity="info">{tr('youReviewedThisAssessmentYourselfSo')}</Alert>}
        {d.extensions.map((e) => <Note key={e.id}>{tr('theDateWasChangedFromTo', { from: showDay(e.from), to: showDay(e.to), reason: e.reason, v3: e.overdue ? ` ${tr('afterTheDatePassed')}` : '', v4: e.by ?? tr('theOffice'), on: showDay(e.on) })}</Note>)}
        <Bar>
          {(d.can.edit || d.can.rate) && <Button variant="outlined" disabled={!dirty || busy} onClick={() => void act(async () => undefined, tr('saved'))}>{tc('save')}</Button>}
          {d.can.edit && <Button variant="contained" disabled={busy} onClick={() => void go('forward', tr('sentToTheUnitManager'), { title: tr('sendToTheUnitManager'), text: tr('allRequirementsAreCompleteYouCannot'), label: tr('send') })}>{tr('sendToTheUnitManager2')}</Button>}
          {d.can.manager && <><Button variant="contained" disabled={busy} onClick={() => void go('manager', tr('sentToTheQualityOffice'), { title: tr('sendToTheQualityOffice'), text: tr('makeSureYouHaveReviewedThe'), label: tr('send') }, { submit: true })}>{tr('sendToTheQualityOffice2')}</Button><Button color="error" onClick={() => setAsk({ title: tr('returnToTheQualityOfficer'), fields: [{ key: 'note', label: tr('whatMustBeChanged'), type: 'area' }], path: 'manager', body: { submit: false }, ok: tr('returnedToTheQualityOfficer'), label: tr('return') })}>{tr('returnToTheQualityOfficer')}</Button></>}
          {d.can.rate && <><Button variant="contained" disabled={busy} onClick={() => void go('reviewed', tr('theReviewIsCompleteAndIt'), { title: tr('finishTheReview'), text: tr('theAssessmentIsPassedOnFor'), label: tr('finishTheReview2') })}>{tr('finishTheReview2')}</Button><Button color="error" onClick={() => setAsk({ title: tr('returnToCompleteWhatIsMissing'), note: tr('yourWrittenNotesOnEachRequirement'), fields: [{ key: 'note', label: tr('whatIsMissing'), type: 'area' }, { key: 'dueOn', label: tr('newDate'), type: 'date', help: tr('currentDate', { dueOn: showDay(d.dueOn) }) }], path: 'return', ok: tr('theAssessmentWasReturnedToThe'), label: tr('return') })}>{tr('returnToTheUnit')}</Button></>}
          {d.can.approve && <Button variant="contained" disabled={busy} onClick={() => void go('approve', tr('theAssessmentWasApprovedAndIts'), { title: tr('approveTheAssessment'), text: tr('theResponsesEvidenceAndUnitData'), label: tr('approve') }, {}, false)}>{tr('approve')}</Button>}
          {d.can.unreview && <Button color="error" onClick={() => setAsk({ title: tr('returnToReview'), fields: [{ key: 'note', label: tr('reason'), type: 'area' }], path: 'unreview', ok: tr('returnedToReview'), label: tr('return') })}>{tr('returnToReview')}</Button>}
          {d.can.extend && <Button onClick={() => setAsk({ title: tr('extendTheDateFor', { unit: tTerm(d.unit) }), note: tr('appliesToThisUnitOnlyAnd'), fields: [{ key: 'dueOn', label: tr('newDate2'), type: 'date', help: tr('currentDate', { dueOn: showDay(d.dueOn) }) }, { key: 'reason', label: tr('extensionReason'), type: 'area' }], path: 'extend', ok: tr('theDateWasExtended'), label: tr('extend') })}>{tr('extendTheDate')}</Button>}
        </Bar>
      </Block>
      {d.data.length > 0 && <Block title={tr('unitDataFromTheSystem')}><Note>{d.status === 'APPROVED' ? tr('fixedAsItWasAtThe') : tr('takenAutomaticallyForTheAssessmentPeriod')}</Note><Tiles wide={5}>{d.data.map((x) => <Tile key={x.key} label={x.label} value={x.value === null ? <Box component="span" sx={{ fontSize: 14 }}>{x.empty ?? tr('notEnoughData')}</Box> : val(x.value, x.suffix)} />)}</Tiles></Block>}
      <Block title={tr('requirements')} action={(d.can.edit || d.can.rate) && <Button size="small" variant={only ? 'contained' : 'outlined'} onClick={() => setOnly(!only)}>{d.can.rate ? tr('notRatedYet', { v0: d.items.length - rated }) : `${fixing ? tr('whatToComplete') : tr('missingOnly')} (${d.items.filter(todo).length})`}</Button>}>
        {!shown.length && <Note>{tr('nothingIsMissing')}</Note>}
        {groups.map((g) => (
          <Box key={g} sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: 'minmax(0, 1fr)' }}>
            <Typography component="h3" sx={{ fontWeight: 800, fontSize: 14, color: C.blue }}>{g}</Typography>
            {shown.filter((i) => `${i.standard} › ${i.axis}` === g).map((raw) => { const i = cur(raw); return (
              <Card key={i.id} variant="outlined" sx={{ p: 1.5, display: 'grid', gap: 1.25, gridTemplateColumns: 'minmax(0, 1fr)', borderInlineStart: `4px solid ${todo(raw) && d.can.edit ? PALETTE.gold : C.border}` }}>
                <Box><Typography sx={{ fontWeight: 700, fontSize: 14.5 }}>{i.code} — {i.title}</Typography>{i.evidence && <Note>{tr('requiredEvidence', { evidence: i.evidence, v1: i.evidenceRequired ? ` ${tr('required')}` : '' })}</Note>}{!i.evidence && i.evidenceRequired && <Note>{tr('evidenceMustBeAttached')}</Note>}{i.metric && <Note>{tr('fromTheSystem', { label: i.metric.label })} <b>{i.metric.value === null && i.metric.empty ? i.metric.empty : val(i.metric.value, i.metric.suffix)}</b></Note>}</Box>
                {d.can.edit ? (
                  <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '200px minmax(0, 1fr)' } }}>
                    <TextField select size="small" label={tr('selfRating')} value={i.selfRating ?? ''} onChange={(e) => set(i.id, { selfRating: e.target.value || null })}><MenuItem value="">{tr('choose')}</MenuItem>{RATINGS.map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
                    <TextField size="small" multiline minRows={2} label={tr('whatWasDoneAndHow')} value={i.text ?? ''} onChange={(e) => set(i.id, { text: e.target.value })} />
                  </Box>
                ) : <Box><Bar><Note>{tr('unitsRating')}</Note>{i.selfRating ? <Tag of={i.selfRating} map={RATING} /> : <Note>{tr('notSet')}</Note>}</Bar>{i.text && <Typography sx={{ fontSize: 14, whiteSpace: 'pre-wrap', mt: 0.5, overflowWrap: 'anywhere' }}>{i.text}</Typography>}</Box>}
                {(i.docs.length > 0 || d.can.edit) && <Bar><DocChips docs={i.docs} onOpen={setDoc} />{d.can.edit && <UploadButton label={tr('attachEvidence')} onFile={upload(raw)} />}</Bar>}
                {d.can.edit && raw.missing && !edits[i.id] && <Typography sx={{ fontSize: 12.5, color: 'warning.dark', fontWeight: 600 }}>{raw.missing}</Typography>}
                {d.can.rate ? (
                  <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '200px minmax(0, 1fr)' }, p: 1.25, borderRadius: 2, bgcolor: '#F6F8FB' }}>
                    <TextField select size="small" label={tr('officesRating')} value={i.rating ?? ''} onChange={(e) => set(i.id, { rating: e.target.value || null })}><MenuItem value="">{tr('choose')}</MenuItem>{RATINGS.map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
                    <TextField size="small" multiline label={tr('noteForTheUnit')} value={i.reviewNote ?? ''} onChange={(e) => set(i.id, { reviewNote: e.target.value })} />
                  </Box>
                ) : review && (i.rating || i.reviewNote) && <Box sx={{ p: 1.25, borderRadius: 2, bgcolor: '#F6F8FB' }}><Bar><Note>{tr('officesRating2')}</Note>{i.rating ? <Tag of={i.rating} map={RATING} /> : <Note>{tr('notSet')}</Note>}</Bar>{i.reviewNote && <Typography sx={{ fontSize: 13.5, mt: 0.5, whiteSpace: 'pre-wrap' }}>{i.reviewNote}</Typography>}</Box>}
              </Card>
            ); })}
          </Box>
        ))}
        {(d.can.edit || d.can.rate) && shown.length > 1 && <Box><Button variant="contained" disabled={!dirty || busy} onClick={() => void act(async () => undefined, tr('saved'))}>{tc('save')}</Button></Box>}
      </Block>
      {ask && <FormDialog title={ask.title} note={ask.note} fields={ask.fields} initial={{}} saveLabel={ask.label} onClose={() => setAsk(null)} onSave={async (v) => { if (dirty) { await save(); setEdits({}); } await call('post', `/quality/assessments/${id}/${ask.path}`, { ...v, ...ask.body }); fb.setOk(ask.ok); reload(); }} />}
      {doc && <DocDialog id={doc} onClose={() => setDoc(null)} onChanged={reload} />}
    </Box>
  );
}
