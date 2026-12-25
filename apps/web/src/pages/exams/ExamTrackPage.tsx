import { useState, type ReactNode } from 'react';
import { Box, Button, Chip, Paper, Tab, Tabs, Typography } from '@mui/material';
import AccountBalanceRoundedIcon from '@mui/icons-material/AccountBalanceRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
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

const TABS: Array<[string, string, ReactNode]> = [['steps', 'سجل المتابعة', <FactCheckRoundedIcon key="i" />], ['info', 'البيانات الأساسية', <InfoRoundedIcon key="i" />], ['files', 'الوثائق والمرفقات', <AttachFileRoundedIcon key="i" />], ['appeals', 'الاعتراضات', <ForumRoundedIcon key="i" />], ['committee', 'لجنة الرصد', <GroupsRoundedIcon key="i" />], ['history', 'السجل التاريخي', <HistoryRoundedIcon key="i" />]];
const two = { display: 'grid', gap: 2, alignItems: 'start' } as const;

// صفحة متابعة مادة واحدة: كل مراحلها ووثائقها وخطابها وسجل تعديلاتها.
export default function ExamTrackPage() {
  const { id } = useParams(); const navigate = useNavigate(); const back = (useLocation().state as { back?: string } | null)?.back; const [params, setParams] = useSearchParams(); const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab')! : 'steps';
  const { data: d, err, reload } = useApi<TrackDetail>(`${BASE}/tracks/${id}`); const fb = useFeedback(); const [edit, setEdit] = useState(false); const [step, setStep] = useState<string | null>(null); const [letterOpen, setLetterOpen] = useState(false);
  const leave = () => navigate(`/exams/tracking${back ?? ''}`); const backButton = <Button startIcon={<ArrowForwardRoundedIcon />} onClick={leave}>كل المواد</Button>;
  if (err) return <Box dir="rtl"><Alert inline severity="error">{err}</Alert>{backButton}</Box>; if (!d) return <Busy />;
  const t = d.track; const defs = d.steps; const label = (k: string) => defs.find((x) => x.key === k)?.label ?? ''; const now = currentKinds(t); const active = t.steps.filter((s) => s.state !== 'SKIPPED'); const is = (...s: string[]) => active.filter((x) => s.includes(x.state));
  const onTime = is('DONE').length; const doneLate = is('DONE_LATE').length; const overdue = is('LATE').length; const noDate = is('NO_DATE').length; const progress = active.length ? Math.round(((onTime + doneLate) / active.length) * 100) : 0;
  const due = onTime + doneLate + overdue; const rate = due ? Math.round((onTime / due) * 100) : null; const late = active.filter((s) => s.lateDays > 0); const avg = late.length ? Math.round((late.reduce((a, s) => a + s.lateDays, 0) / late.length) * 10) / 10 : 0;
  const specialty = [t.specialty, t.studyTrack].filter(Boolean).join('، '); const openAppeals = d.appeals.filter((a) => a.status === 'SUBMITTED' || a.status === 'UNDER_REVIEW').length; const gap = rate !== null && d.previous ? rate - d.previous.rate : null;
  const show = (v: string) => setParams((o) => { const n = new URLSearchParams(o); if (v === 'steps') n.delete('tab'); else n.set('tab', v); return n; }, { replace: true, state: { back } });
  const removable = t.canUpdate && !t.letter && !d.fileCount && t.steps.every((s) => !s.doneDate); const lateText = (s: Step) => (s.lateDays ? days(s.lateDays) : s.doneDate ? 'لا يوجد' : '—');
  const remove = async () => { if (window.confirm('حذف سجل هذه المادة؟ يمكن إضافتها من جديد لاحقاً.') && (await fb.run(() => call('delete', `${BASE}/tracks/${t.id}`)))) leave(); };
  const facts: Array<[string, string, ReactNode, string]> = [['الكلية', t.collegeName ?? '—', <AccountBalanceRoundedIcon key="i" />, TONES.blue.main], ['الاختصاص', specialty || '—', <HubRoundedIcon key="i" />, TONES.green.main], ['السنة الدراسية', yearName(t.yearLevel), <SchoolRoundedIcon key="i" />, TONES.navy.main], ['الفصل الدراسي', t.term, <CalendarMonthRoundedIcon key="i" />, TONES.blue.main], ['المدرّس', t.teacherName, <PersonRoundedIcon key="i" />, TONES.gold.main]];
  const letterCard = d.letter ? <><Lines items={[['رقم الخطاب', d.letter.number], ['تاريخ الخطاب', dmy(d.letter.issuedAt)], ['آخر موعد لتسليم الأسئلة', dmy(d.letter.dueDate)], ['حالة الخطاب', LETTER_STATUS[d.letter.status]?.[0]]]} /><Box><Button variant="outlined" size="small" onClick={() => setLetterOpen(true)}>عرض الخطاب</Button></Box></> : <Note>{t.letter ? `صدر لهذه المادة خطاب التكليف رقم ${t.letter}.` : 'لم يصدر خطاب تكليف لهذه المادة بعد.'}</Note>;
  return (
    <Box dir="rtl" sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Paper elevation={0} sx={{ p: { xs: 2, md: 2.5 }, borderRadius: '16px', border: `1px solid ${universityColors.border}`, background: 'linear-gradient(270deg, #FFFFFF 0%, #F3F6FA 55%, #EAF0F6 100%)', display: 'grid', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          <MenuBookRoundedIcon sx={{ fontSize: 40, color: universityColors.navy }} />
          <Typography component="h1" sx={{ fontSize: { xs: 19, md: 25 }, fontWeight: 800, color: universityColors.navyDark, overflowWrap: 'anywhere' }}>{t.courseName}</Typography>{t.courseCode && <Chip size="small" variant="outlined" label={t.courseCode} />}<StateChip track={t} />
          <Box sx={{ flex: 1 }} />{removable && <Button color="error" onClick={() => void remove()}>حذف السجل</Button>}{backButton}
        </Box>
        <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(5, minmax(0, 1fr))' } }}>
          {facts.map(([k, v, icon, color]) => <Box key={k} sx={{ bgcolor: '#fff', border: `1px solid ${universityColors.border}`, borderRadius: '12px', p: 1.25, minWidth: 0 }}><Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, '& svg': { fontSize: 20, color } }}>{icon}<Typography color="text.secondary" sx={{ fontSize: 12.5 }}>{k}</Typography></Box><Typography sx={{ mt: 0.5, fontSize: 14, fontWeight: 700, overflowWrap: 'anywhere' }}>{v}</Typography></Box>)}
        </Box>
      </Paper>
      {fb.node}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) minmax(0, 2.6fr)' } }}>
        <Block>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Ring size={92} value={progress} text={`${progress}%`} label="نسبة الإنجاز" color={TONES.green.main} />
            <Box sx={{ minWidth: 0 }}><Typography sx={{ fontWeight: 800, fontSize: 15.5 }}>نسبة الإنجاز الكلية</Typography><Note>أُنجزت {onTime + doneLate} من {active.length} عمليات.</Note>
              {gap !== null && <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: gap < 0 ? TONES.red.main : TONES.green.main }}>{gap === 0 ? 'الالتزام مثل' : `الالتزام ${gap > 0 ? 'أعلى' : 'أقل'} بـ ${Math.abs(gap)}% من`} {d.previous!.term}</Typography>}
            </Box>
          </Box>
        </Block>
        <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr))' } }}>
          <StatTile label="منجزة في الموعد" value={onTime} icon={<CheckCircleRoundedIcon />} tone="green" />
          <StatTile label="متأخرة" value={overdue + doneLate} hint={doneLate ? `أُنجزت بتأخير: ${doneLate}` : undefined} icon={<ErrorRoundedIcon />} tone="red" />
          <StatTile label="قيد المتابعة" value={now.size} icon={<HourglassBottomRoundedIcon />} tone="gold" />
          <StatTile label="لم يحن موعدها" value={active.length - due - now.size} hint={noDate ? `بلا موعد: ${noDate}` : undefined} icon={<CalendarMonthRoundedIcon />} tone="navy" />
        </Box>
      </Box>
      <Paper elevation={0} sx={{ border: `1px solid ${universityColors.border}`, borderRadius: '12px', overflow: 'hidden' }}>
        <Tabs value={tab} onChange={(_, v: string) => { setEdit(false); show(v); }} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>{TABS.map(([k, l, icon]) => <Tab key={k} value={k} label={l} icon={icon as React.ReactElement} iconPosition="start" sx={{ fontWeight: 700, minHeight: 56, gap: 1, '& .MuiTab-icon': { m: 0 }, flex: { lg: 1 } }} />)}</Tabs>
      </Paper>
      {tab === 'steps' && (
        <>
          <Box sx={{ ...two, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: edit ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 3fr)' } }}>
            {!edit && <Block title="مراحل المتابعة"><Journey track={t} defs={defs} letter={d.letter} /></Block>}
            <Block title="تفاصيل متابعة العمليات الامتحانية" action={<>{t.canUpdate && !edit && <Button size="small" variant="contained" onClick={() => setEdit(true)}>تعديل المواعيد والتنفيذ</Button>}<Export title={`متابعة مادة ${t.courseName} - ${t.teacherName} - ${t.term}`} heads={['العملية', 'الجهة المسؤولة', 'الموعد المحدد', 'تاريخ التنفيذ', 'التأخير', 'الحالة', 'الملاحظات']} rows={() => t.steps.map((s) => [label(s.kind), defs.find((x) => x.key === s.kind)?.party ?? '', dmy(s.dueDate), dmy(s.doneDate), lateText(s), stepText(s, now.has(s.kind)), s.note ?? '—'])} /></>}>
              {t.canUpdate && !edit && !t.steps.some((s) => s.dueDate) && <Alert inline severity="info">لم تُحدَّد مواعيد لهذه المادة بعد. اضغط «تعديل المواعيد والتنفيذ» لتحديدها.</Alert>}
              {edit ? <StepsEditor track={t} defs={defs} today={d.today} onSaved={reload} onCancel={() => setEdit(false)} /> : (
                <BoardTable>
                <Grid heads={['العملية', 'الموعد المحدد', 'تاريخ التنفيذ الفعلي', 'التأخير', 'الحالة', 'الملاحظات', 'الإجراءات']} count={t.steps.length}>
                  {t.steps.map((s) => <tr key={s.kind}><td><b>{label(s.kind)}</b></td><td>{dmy(s.dueDate)}</td><td>{dmy(s.doneDate)}</td><td style={{ color: s.lateDays ? TONES.red.main : undefined, fontWeight: s.lateDays ? 700 : undefined }}>{lateText(s)}</td><td><StepChip step={s} current={now.has(s.kind)} /></td><td style={{ overflowWrap: 'anywhere' }}>{s.note ?? '—'}</td><td><Button size="small" variant="outlined" aria-label={`عرض ${label(s.kind)}`} onClick={() => setStep(s.kind)}>عرض</Button></td></tr>)}
                </Grid>
                </BoardTable>
              )}
            </Block>
          </Box>
          {!edit && (
            <Box sx={{ ...two, alignItems: 'stretch', '& > .MuiCard-root': { alignContent: 'start' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(3, minmax(0, 1fr))' } }}>
              <Block title="المرفقات" action={d.canFiles && <Button size="small" onClick={() => show('files')}>عرض الكل</Button>}><TrackFiles brief d={d} defs={defs} onChanged={reload} /></Block>
              <Block title="معلومات الخطاب">{letterCard}</Block>
              <Block title="إحصائيات سريعة"><Lines items={[['متوسط التأخير', avg ? `${avg} يوم` : 'لا يوجد'], ['أعلى تأخير', late.length ? days(Math.max(...late.map((s) => s.lateDays))) : 'لا يوجد'], ['نسبة الالتزام', rate === null ? '—' : `${rate}%`]]} /><LateBars track={t} defs={defs} /></Block>
            </Box>
          )}
        </>
      )}
      {tab === 'info' && <><Block title="البيانات الأساسية"><Info items={[['المادة', t.courseName], ['رمز المادة', t.courseCode], ['المدرّس', t.teacherName], ['الكلية', t.collegeName], ['الاختصاص', specialty], ['السنة الدراسية', yearName(t.yearLevel)], ['الفصل الدراسي', t.term], ['الحالة', <StateChip key="s" track={t} />]]} /><Note>هذه البيانات من تكليفات التدريس في المنظومة، ولا تُدخل يدوياً.</Note></Block><Box sx={{ maxWidth: 560 }}><Block title="خطاب التكليف">{letterCard}</Block></Box></>}
      {tab === 'files' && <Block title="الوثائق والمرفقات"><TrackFiles d={d} defs={defs} onChanged={reload} /></Block>}
      {tab === 'appeals' && (
        <>
          <Block title="موعد معالجة الاعتراضات"><StepsEditor track={t} defs={defs} kinds={['OBJECTIONS']} today={d.today} onSaved={reload} /></Block>
          <Block title={`اعتراضات الطلاب المسجّلة (${d.appeals.length})`}>
            {d.linked ? <><Info items={[['إجمالي الاعتراضات', d.appeals.length], ['قيد المراجعة', openAppeals], ['مقبولة', d.appeals.filter((a) => a.status === 'ACCEPTED').length], ['مرفوضة', d.appeals.filter((a) => a.status === 'REJECTED').length]]} />
              <Grid heads={['م', 'تاريخ التقديم', 'الحالة', 'تاريخ البت']} count={d.appeals.length} empty="لا توجد اعتراضات مسجّلة على هذه المادة.">{d.appeals.map((a, i) => <tr key={a.id}><td>{i + 1}</td><td>{stamp(a.createdAt)}</td><td>{APPEAL_LABELS[a.status as AppealStatus] ?? '—'}</td><td>{a.decidedAt ? stamp(a.decidedAt) : '—'}</td></tr>)}</Grid>
              <Note>تُحسب من تظلّمات الطلاب المقدّمة عبر النظام. أسماء الطلاب وعلاماتهم في صفحة التظلمات لمن يملك صلاحيتها.</Note></> : <Note>المادة غير مربوطة بمقرر في النظام، فلا يمكن عدّ اعتراضاتها تلقائياً.</Note>}
          </Block>
        </>
      )}
      {tab === 'committee' && <Block title="متابعة لجنة الرصد"><StepsEditor track={t} defs={defs} kinds={['COMMITTEE_IN', 'COMMITTEE_OUT']} today={d.today} onSaved={reload} /></Block>}
      {tab === 'history' && <Block title={`السجل التاريخي (${d.logs.length})`}><TrackLogs logs={d.logs} /></Block>}
      {!t.canUpdate && <Note>لديك صلاحية العرض فقط.</Note>}
      {step && <StepDialog key={step} d={d} kind={step} onClose={() => setStep(null)} onChanged={reload} />}
      {letterOpen && d.letter && <DocxPreview title={`خطاب التكليف رقم ${d.letter.number}`} name={`خطاب تكليف ${d.letter.number} - ${t.teacherName}.docx`} load={() => fetchFile('post', '/letters/files', { ids: [d.letter!.id] })} onClose={() => setLetterOpen(false)} />}
    </Box>
  );
}
