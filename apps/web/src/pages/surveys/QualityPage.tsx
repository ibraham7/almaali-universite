import { tc } from '../../i18n';
import { tr } from './i18n';
import { useState } from 'react';
import { Box, Button, Chip } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { apiClient } from '../../api/client';
import { call, useApi } from '../../api/useApi';
import { useConfirm } from '../../components/useConfirm';
import { Bar, Block, Busy, FormDialog, Grid, Note, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import SurveyEditor from './SurveyEditor';
import SurveyResults from './SurveyResults';
import { AUDIENCE, COURSE_TEMPLATE, emptyQuestion, KIND, STATUS, type Draft, type SurveyList, type SurveyRow } from './surveysApi';

const blank = (course: boolean): Draft => ({ title: course ? tr('courseAndInstructorEvaluation') : '', intro: '', kind: course ? 'COURSE' : 'GENERAL', audience: 'STUDENTS', collegeId: '', opensOn: '', closesOn: '', questions: course ? COURSE_TEMPLATE : [emptyQuestion()] });

export default function QualityPage() {
  const fb = useFeedback(); const { sure, node: question } = useConfirm(); const { data, err, reload } = useApi<SurveyList>('/surveys'); const [edit, setEdit] = useState<Draft | null>(null); const [res, setRes] = useState<string | null>(null); const [ext, setExt] = useState<SurveyRow | null>(null);
  if (res) return <SurveyResults id={res} onBack={() => setRes(null)} />;
  if (edit && data) return <SurveyEditor draft={edit} colleges={data.colleges} onBack={() => setEdit(null)} onSaved={() => { setEdit(null); fb.setOk(tr('theSurveyWasSavedAsA')); reload(); }} />;
  const status = async (s: SurveyRow, to: string, title: string, label: string, ok: string, text?: string) => { if ((await sure({ title, text, label })) && (await fb.run(() => call('post', `/surveys/${s.id}/status`, { status: to }), ok))) reload(); };
  const remove = async (s: SurveyRow) => { if ((await sure({ title: tr('deleteTheDraft', { title: s.title }), label: tc('delete'), danger: true })) && (await fb.run(() => call('delete', `/surveys/${s.id}`), tr('theDraftWasDeleted')))) reload(); };
  // i18n-data: عنوان النسخة يُحفظ مع الاستبيان.
  const load = (s: SurveyRow, copy: boolean) => void fb.run(async () => { const d = (await apiClient.get<Draft>(`/surveys/${s.id}`)).data; setEdit({ id: copy ? undefined : s.id, title: copy ? `${d.title} (نسخة)` : d.title, intro: d.intro ?? '', kind: d.kind, audience: d.audience, collegeId: d.collegeId ?? '', opensOn: copy ? '' : d.opensOn ?? '', closesOn: copy ? '' : d.closesOn ?? '', questions: d.questions.map((q) => ({ type: q.type, text: q.text, options: q.options, required: q.required })) }); });
  return (
    <Box>
      <Block title={tr('surveys')} action={data?.canCreate && <><Button size="small" variant="contained" onClick={() => setEdit(blank(true))}>{tr('courseEvaluationReadyTemplate')}</Button><Button size="small" variant="outlined" onClick={() => setEdit(blank(false))}>{tr('generalSurvey')}</Button></>}>
        {fb.node}{question}{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
        {data && <Grid heads={[tr('survey'), tr('for'), tr('period'), tr('status'), tr('responses'), '']} count={data.rows.length} empty={tr('thereAreNoSurveysYet')}>
          {data.rows.map((s) => <tr key={s.id}><td><b>{s.title}</b><Note>{tr('question', { v0: KIND[s.kind], count: s.questions })}</Note></td><td>{AUDIENCE[s.audience]}{s.college && <Note>{s.college}</Note>}</td><td>{s.opensOn || s.closesOn ? `${s.opensOn ? `${tr('from', { opensOn: s.opensOn })} ` : ''}${s.closesOn ? tr('until', { closesOn: s.closesOn }) : ''}` : tr('open')}</td><td><Tag of={s.status} map={STATUS} /> {s.status === 'PUBLISHED' && !s.open && <Chip size="small" label={tr('outsideThePeriod')} />}</td><td>{s.responses}</td>
            <td><Bar>{s.canResults && <Button size="small" variant="outlined" onClick={() => setRes(s.id)}>{tr('results')}</Button>}{s.canManage && <>{s.status === 'DRAFT' && <><Button size="small" variant="contained" onClick={() => void status(s, 'PUBLISHED', tr('publishTheSurvey'), tr('publish'), tr('theSurveyWasPublished'), tr('itsQuestionsCannotBeEditedAfter'))}>{tr('publish')}</Button><Button size="small" onClick={() => load(s, false)}>{tr('edit')}</Button><Button size="small" color="error" onClick={() => void remove(s)}>{tc('delete')}</Button></>}{s.status === 'PUBLISHED' && <Button size="small" onClick={() => void status(s, 'CLOSED', tr('closeTheSurvey'), tr('closeTheSurvey2'), tr('theSurveyWasClosed'))}>{tc('close')}</Button>}{s.status === 'CLOSED' && <Button size="small" onClick={() => void status(s, 'PUBLISHED', tr('reopenTheSurvey'), tr('reopen'), tr('itWasReopened'))}>{tr('reopen')}</Button>}{s.status !== 'DRAFT' && <><Button size="small" onClick={() => setExt(s)}>{tr('editThePeriod')}</Button><Button size="small" onClick={() => load(s, true)}>{tr('copy')}</Button></>}</>}</Bar></td></tr>)}
        </Grid>}
      </Block>
      {ext && <FormDialog title={tr('editTheClosingDate')} initial={{ closesOn: ext.closesOn }} fields={[{ key: 'closesOn', label: tr('availableUntil2'), type: 'date', help: tr('emptyNoDate') }]} onClose={() => setExt(null)} onSave={async (v) => { await call('post', `/surveys/${ext.id}/extend`, v); fb.setOk(tr('thePeriodWasEdited')); reload(); }} />}
    </Box>
  );
}
