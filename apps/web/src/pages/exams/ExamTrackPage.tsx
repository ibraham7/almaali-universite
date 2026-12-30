import { tr } from './i18n';
import { end, dir, joinList, tc } from '../../i18n';
import { PreviousArrowIcon } from '../../components/directionIcons';
import { useState, type ReactNode } from 'react';
import { Box, Button, Chip, Paper, Tab, Tabs, Typography } from '@mui/material';
import AccountBalanceRoundedIcon from '@mui/icons-material/AccountBalanceRounded';
import AttachFileRoundedIcon from '@mui/icons-material/AttachFileRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ErrorRoundedIcon from '@mui/icons-material/ErrorRounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import ForumRoundedIcon from '@mui/icons-material/ForumRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import HourglassBottomRoundedIcon from '@mui/icons-material/HourglassBottomRounded';
import HubRoundedIcon from '@mui/icons-material/HubRounded';
import InfoRoundedIcon from '@mui/icons-material/InfoRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Alert from '../../components/FeedbackAlert';
import { APPEAL_LABELS, type AppealStatus } from '../../api/exams';
import { call, useApi } from '../../api/useApi';
import { StatTile } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../../theme/theme';
import { Block, Busy, Export, Grid, Info, Note } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { BoardTable } from './followup/board';
import DocxPreview from './followup/DocxPreview';
import StepDialog from './followup/StepDialog';
import StepsEditor from './followup/StepsEditor';
import TrackFiles from './followup/TrackFiles';
import TrackLogs from './followup/TrackLogs';
import { Journey, LateBars, Lines } from './followup/TrackSide';
import { Ring, StateChip, StepChip } from './followup/trackParts';
import { BASE, LETTER_STATUS, currentKinds, days, dmy, fetchFile, stamp, stepText, yearName, type Step, type TrackDetail } from './followup/followupApi';

const TABS: Array<[string, string, ReactNode]> = [['steps', tr('followUpLog'), <FactCheckRoundedIcon key="i" />], ['info', tr('basicDetails'), <InfoRoundedIcon key="i" />], ['files', tr('documentsAndAttachments'), <AttachFileRoundedIcon key="i" />], ['appeals', tr('objections'), <ForumRoundedIcon key="i" />], ['committee', tr('gradeRecordingCommittee'), <GroupsRoundedIcon key="i" />], ['history', tr('history'), <HistoryRoundedIcon key="i" />]];
const two = { display: 'grid', gap: 2, alignItems: 'start' } as const;

// صفحة متابعة مادة واحدة: كل مراحلها ووثائقها وخطابها وسجل تعديلاتها.
export default function ExamTrackPage() {
  const { id } = useParams(); const navigate = useNavigate(); const back = (useLocation().state as { back?: string } | null)?.back; const [params, setParams] = useSearchParams(); const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab')! : 'steps';
  const { data: d, err, reload } = useApi<TrackDetail>(`${BASE}/tracks/${id}`); const fb = useFeedback(); const [edit, setEdit] = useState(false); const [step, setStep] = useState<string | null>(null); const [letterOpen, setLetterOpen] = useState(false);
  const leave = () => navigate(`/exams/tracking${back ?? ''}`); const backButton = <Button startIcon={<PreviousArrowIcon />} onClick={leave}>{tr('allCourses')}</Button>;
  if (err) return <Box dir={dir}><Alert inline severity="error">{err}</Alert>{backButton}</Box>; if (!d) return <Busy />;
  const t = d.track; const defs = d.steps; const label = (k: string) => defs.find((x) => x.key === k)?.label ?? ''; const now = currentKinds(t); const active = t.steps.filter((s) => s.state !== 'SKIPPED'); const is = (...s: string[]) => active.filter((x) => s.includes(x.state));
  const onTime = is('DONE').length; const doneLate = is('DONE_LATE').length; const overdue = is('LATE').length; const noDate = is('NO_DATE').length; const progress = active.length ? Math.round(((onTime + doneLate) / active.length) * 100) : 0;
  const due = onTime + doneLate + overdue; const rate = due ? Math.round((onTime / due) * 100) : null; const late = active.filter((s) => s.lateDays > 0); const avg = late.length ? Math.round((late.reduce((a, s) => a + s.lateDays, 0) / late.length) * 10) / 10 : 0;
  const specialty = joinList([t.specialty, t.studyTrack].filter(Boolean)); const openAppeals = d.appeals.filter((a) => a.status === 'SUBMITTED' || a.status === 'UNDER_REVIEW').length; const gap = rate !== null && d.previous ? rate - d.previous.rate : null;
  const show = (v: string) => setParams((o) => { const n = new URLSearchParams(o); if (v === 'steps') n.delete('tab'); else n.set('tab', v); return n; }, { replace: true, state: { back } });
  const removable = t.canUpdate && !t.letter && !d.fileCount && t.steps.every((s) => !s.doneDate); const lateText = (s: Step) => (s.lateDays ? days(s.lateDays) : s.doneDate ? tr('none') : '—');
  const remove = async () => { if (window.confirm(tr('deleteTheRecordOfThisCourse')) && (await fb.run(() => call('delete', `${BASE}/tracks/${t.id}`)))) leave(); };
  const facts: Array<[string, string, ReactNode, string]> = [[tr('college'), t.collegeName ?? '—', <AccountBalanceRoundedIcon key="i" />, TONES.blue.main], [tr('specialty'), specialty || '—', <HubRoundedIcon key="i" />, TONES.green.main], [tr('yearOfStudy'), yearName(t.yearLevel), <SchoolRoundedIcon key="i" />, TONES.navy.main], [tr('semester'), t.term, <CalendarMonthRoundedIcon key="i" />, TONES.blue.main], [tr('instructor2'), t.teacherName, <PersonRoundedIcon key="i" />, TONES.gold.main]];
  const letterCard = d.letter ? <><Lines items={[[tr('letterNumber'), d.letter.number], [tr('letterDate'), dmy(d.letter.issuedAt)], [tr('deadlineForSubmittingTheQuestions'), dmy(d.letter.dueDate)], [tr('letterStatus'), LETTER_STATUS[d.letter.status]?.[0]]]} /><Box><Button variant="outlined" size="small" onClick={() => setLetterOpen(true)}>{tr('viewTheLetter')}</Button></Box></> : <Note>{t.letter ? tr('assignmentLetterNumberWasIssuedFor', { letter: t.letter }) : tr('noAssignmentLetterHasBeenIssued')}</Note>;
  return (
    <Box dir={dir} sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Paper elevation={0} sx={{ p: { xs: 2, md: 2.5 }, borderRadius: '16px', border: `1px solid ${universityColors.border}`, background: `linear-gradient(to ${end}, #FFFFFF 0%, #F3F6FA 55%, #EAF0F6 100%)`, display: 'grid', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          <MenuBookRoundedIcon sx={{ fontSize: 40, color: universityColors.navy }} />
          <Typography component="h1" sx={{ fontSize: { xs: 19, md: 25 }, fontWeight: 800, color: universityColors.navyDark, overflowWrap: 'anywhere' }}>{t.courseName}</Typography>{t.courseCode && <Chip size="small" variant="outlined" label={t.courseCode} />}<StateChip track={t} />
          <Box sx={{ flex: 1 }} />{removable && <Button color="error" onClick={() => void remove()}>{tr('deleteTheRecord')}</Button>}{backButton}
        </Box>
        <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(5, minmax(0, 1fr))' } }}>
          {facts.map(([k, v, icon, color]) => <Box key={k} sx={{ bgcolor: '#fff', border: `1px solid ${universityColors.border}`, borderRadius: '12px', p: 1.25, minWidth: 0 }}><Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, '& svg': { fontSize: 20, color } }}>{icon}<Typography color="text.secondary" sx={{ fontSize: 12.5 }}>{k}</Typography></Box><Typography sx={{ mt: 0.5, fontSize: 14, fontWeight: 700, overflowWrap: 'anywhere' }}>{v}</Typography></Box>)}
        </Box>
      </Paper>
      {fb.node}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) minmax(0, 2.6fr)' } }}>
        <Block>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Ring size={92} value={progress} text={`${progress}%`} label={tr('completionRate')} color={TONES.green.main} />
            <Box sx={{ minWidth: 0 }}><Typography sx={{ fontWeight: 800, fontSize: 15.5 }}>{tr('overallCompletionRate')}</Typography><Note>{tr('ofOperationsCompleted', { v0: onTime + doneLate, count: active.length })}</Note>
              {gap !== null && <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: gap < 0 ? TONES.red.main : TONES.green.main }}>{gap === 0 ? tr('complianceIsTheSameAs') : tr('complianceIsByThan', { v0: gap > 0 ? tr('higher') : tr('lower'), gap: Math.abs(gap) })} {d.previous!.term}</Typography>}
            </Box>
          </Box>
        </Block>
        <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr))' } }}>
          <StatTile label={tr('completedOnTime')} value={onTime} icon={<CheckCircleRoundedIcon />} tone="green" />
          <StatTile label={tr('overdue')} value={overdue + doneLate} hint={doneLate ? tr('completedLate', { doneLate }) : undefined} icon={<ErrorRoundedIcon />} tone="red" />
          <StatTile label={tr('beingFollowedUp')} value={now.size} icon={<HourglassBottomRoundedIcon />} tone="gold" />
          <StatTile label={tr('notDueYet')} value={active.length - due - now.size} hint={noDate ? tr('noDate', { noDate }) : undefined} icon={<CalendarMonthRoundedIcon />} tone="navy" />
        </Box>
      </Box>
      <Paper elevation={0} sx={{ border: `1px solid ${universityColors.border}`, borderRadius: '12px', overflow: 'hidden' }}>
        <Tabs value={tab} onChange={(_, v: string) => { setEdit(false); show(v); }} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>{TABS.map(([k, l, icon]) => <Tab key={k} value={k} label={l} icon={icon as React.ReactElement} iconPosition="start" sx={{ fontWeight: 700, minHeight: 56, gap: 1, '& .MuiTab-icon': { m: 0 }, flex: { lg: 1 } }} />)}</Tabs>
      </Paper>
      {tab === 'steps' && (
        <>
          <Box sx={{ ...two, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: edit ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 3fr)' } }}>
            {!edit && <Block title={tr('followUpStages')}><Journey track={t} defs={defs} letter={d.letter} /></Block>}
            <Block title={tr('followUpDetailsOfTheExam')} action={<>{t.canUpdate && !edit && <Button size="small" variant="contained" onClick={() => setEdit(true)}>{tr('editDatesAndCompletion')}</Button>}<Export title={tr('followUpOf', { courseName: t.courseName, teacherName: t.teacherName, term: t.term })} heads={[tr('operation'), tr('responsibleParty'), tr('setDate'), tr('completionDate'), tr('delay'), tr('status'), tr('notes')]} rows={() => t.steps.map((s) => [label(s.kind), defs.find((x) => x.key === s.kind)?.party ?? '', dmy(s.dueDate), dmy(s.doneDate), lateText(s), stepText(s, now.has(s.kind)), s.note ?? '—'])} /></>}>
              {t.canUpdate && !edit && !t.steps.some((s) => s.dueDate) && <Alert inline severity="info">{tr('noDatesHaveBeenSetFor')}</Alert>}
              {edit ? <StepsEditor track={t} defs={defs} today={d.today} onSaved={reload} onCancel={() => setEdit(false)} /> : (
                <BoardTable>
                <Grid heads={[tr('operation'), tr('setDate'), tr('actualCompletionDate'), tr('delay'), tr('status'), tr('notes'), tr('actions')]} count={t.steps.length}>
                  {t.steps.map((s) => <tr key={s.kind}><td><b>{label(s.kind)}</b></td><td>{dmy(s.dueDate)}</td><td>{dmy(s.doneDate)}</td><td style={{ color: s.lateDays ? TONES.red.main : undefined, fontWeight: s.lateDays ? 700 : undefined }}>{lateText(s)}</td><td><StepChip step={s} current={now.has(s.kind)} /></td><td style={{ overflowWrap: 'anywhere' }}>{s.note ?? '—'}</td><td><Button size="small" variant="outlined" aria-label={tr('view2', { kind: label(s.kind) })} onClick={() => setStep(s.kind)}>{tc('view')}</Button></td></tr>)}
                </Grid>
                </BoardTable>
              )}
            </Block>
          </Box>
          {!edit && (
            <Box sx={{ ...two, alignItems: 'stretch', '& > .MuiCard-root': { alignContent: 'start' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(3, minmax(0, 1fr))' } }}>
              <Block title={tr('attachments')} action={d.canFiles && <Button size="small" onClick={() => show('files')}>{tc('viewAll')}</Button>}><TrackFiles brief d={d} defs={defs} onChanged={reload} /></Block>
              <Block title={tr('letterDetails')}>{letterCard}</Block>
              <Block title={tr('quickStatistics')}><Lines items={[[tr('averageDelay'), avg ? tr('day', { count: avg }) : tr('none')], [tr('highestDelay'), late.length ? days(Math.max(...late.map((s) => s.lateDays))) : tr('none')], [tr('complianceRate'), rate === null ? '—' : `${rate}%`]]} /><LateBars track={t} defs={defs} /></Block>
            </Box>
          )}
        </>
      )}
      {tab === 'info' && <><Block title={tr('basicDetails')}><Info items={[[tr('course2'), t.courseName], [tr('courseCode2'), t.courseCode], [tr('instructor2'), t.teacherName], [tr('college'), t.collegeName], [tr('specialty'), specialty], [tr('yearOfStudy'), yearName(t.yearLevel)], [tr('semester'), t.term], [tr('status'), <StateChip key="s" track={t} />]]} /><Note>{tr('thisDataComesFromTheTeaching')}</Note></Block><Box sx={{ maxWidth: 560 }}><Block title={tr('assignmentLetter')}>{letterCard}</Block></Box></>}
      {tab === 'files' && <Block title={tr('documentsAndAttachments')}><TrackFiles d={d} defs={defs} onChanged={reload} /></Block>}
      {tab === 'appeals' && (
        <>
          <Block title={tr('objectionHandlingDate')}><StepsEditor track={t} defs={defs} kinds={['OBJECTIONS']} today={d.today} onSaved={reload} /></Block>
          <Block title={tr('recordedStudentObjections', { appeals: d.appeals.length })}>
            {d.linked ? <><Info items={[[tr('totalObjections'), d.appeals.length], [tr('underReview'), openAppeals], [tr('accepted'), d.appeals.filter((a) => a.status === 'ACCEPTED').length], [tr('rejected'), d.appeals.filter((a) => a.status === 'REJECTED').length]]} />
              <Grid heads={[tr('no'), tr('submissionDate'), tr('status'), tr('decisionDate')]} count={d.appeals.length} empty={tr('thereAreNoRecordedObjectionsOn')}>{d.appeals.map((a, i) => <tr key={a.id}><td>{i + 1}</td><td>{stamp(a.createdAt)}</td><td>{APPEAL_LABELS[a.status as AppealStatus] ?? '—'}</td><td>{a.decidedAt ? stamp(a.decidedAt) : '—'}</td></tr>)}</Grid>
              <Note>{tr('countedFromTheStudentAppealsSubmitted')}</Note></> : <Note>{tr('theCourseIsNotLinkedTo')}</Note>}
          </Block>
        </>
      )}
      {tab === 'committee' && <Block title={tr('gradeRecordingCommitteeFollowUp')}><StepsEditor track={t} defs={defs} kinds={['COMMITTEE_IN', 'COMMITTEE_OUT']} today={d.today} onSaved={reload} /></Block>}
      {tab === 'history' && <Block title={tr('history2', { logs: d.logs.length })}><TrackLogs logs={d.logs} /></Block>}
      {!t.canUpdate && <Note>{tr('youHaveViewPermissionOnly')}</Note>}
      {step && <StepDialog key={step} d={d} kind={step} onClose={() => setStep(null)} onChanged={reload} />}
      {letterOpen && d.letter && <DocxPreview title={tr('assignmentLetterNumber', { number: d.letter.number })} name={tr('assignmentLetterDocx', { number: d.letter.number, teacherName: t.teacherName })} load={() => fetchFile('post', '/letters/files', { ids: [d.letter!.id] })} onClose={() => setLetterOpen(false)} />}
    </Box>
  );
}
