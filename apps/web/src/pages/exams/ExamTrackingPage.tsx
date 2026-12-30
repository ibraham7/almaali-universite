import { tr } from './i18n';
import { dir, joinList, locale } from '../../i18n';
import { useMemo, useState } from 'react';
import { Box, Button, Checkbox, Tab, Tabs } from '@mui/material';
import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import ErrorRoundedIcon from '@mui/icons-material/ErrorRounded';
import EventAvailableRoundedIcon from '@mui/icons-material/EventAvailableRounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import FileDownloadRoundedIcon from '@mui/icons-material/FileDownloadRounded';
import HourglassBottomRoundedIcon from '@mui/icons-material/HourglassBottomRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Alert from '../../components/FeedbackAlert';
import { apiClient } from '../../api/client';
import { call, useApi } from '../../api/useApi';
import { matches } from '../help/helpApi';
import { Block, Busy, Export, FormDialog, Grid, Note, Pager, Pick, Search } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { BoardBanner, BoardCard, BoardTable, BoardTile, PhaseLine, RingBox, StageCell, YearChip } from './followup/board';
import { exportReport } from './followup/reportExport';
import ReportTab from './followup/ReportTab';
import TermPick from './followup/TermPick';
import { StateChip } from './followup/trackParts';
import { BASE, dmy, stateText, yearName, type Report, type Term, type Track, type TrackList } from './followup/followupApi';

const PAGE = 25;
const STATES: Array<[string, string]> = [['LATE', tr('overdue')], ['FOLLOW', tr('beingFollowedUp')], ['WAITING', tr('notDueYet')], ['NO_DATE', tr('noDates')], ['DONE', tr('completedOnTime')], ['DONE_LATE', tr('completedLate2')]];
const texts = (v: Array<string | null>): Array<[string, string]> => [...new Set(v.filter((x): x is string => Boolean(x)))].sort((a, b) => a.localeCompare(b, locale('ar'))).map((x) => [x, x]);

// رحلة كل مادة امتحانياً: من تسليم الأسئلة حتى الرصد والاعتراضات. الحالة والتأخير يحسبهما الخادم من المواعيد.
export default function ExamTrackingPage() {
  const [params, setParams] = useSearchParams(); const tab = params.get('tab') === 'reports' ? 'reports' : 'list'; const { data: terms, err: termErr } = useApi<Term[]>(`${BASE}/terms`); const navigate = useNavigate(); const [version, setVersion] = useState(0); const fb = useFeedback();
  const first = terms?.find((t) => t.current) ?? terms?.[0]; const year = params.get('year') ?? first?.yearLabel ?? ''; const termId = params.has('year') ? params.get('term') ?? '' : first?.id ?? ''; const term = terms?.find((t) => t.id === termId);
  const scopeQuery = termId ? `termId=${termId}` : `year=${encodeURIComponent(year)}`; const { data: d, err, reload } = useApi<TrackList>(first ? `${BASE}/tracks?${scopeQuery}` : null);
  const [q, setQ] = useState(''); const get = (k: string) => params.get(k) ?? ''; const college = get('college'); const specialty = get('specialty'); const level = get('level'); const state = get('state'); const page = Number(get('page')) || 1; const [picked, setPicked] = useState<Set<string>>(new Set()); const [focusId, setFocusId] = useState<string | null>(null); const [bulk, setBulk] = useState(false); const [busy, setBusy] = useState(false);
  // المرشحات محفوظة في عنوان الصفحة، فتبقى عند الرجوع من صفحة المادة. تغيير أي مرشح يعيد إلى الصفحة الأولى.
  const put = (c: Record<string, string>) => setParams((o) => { const n = new URLSearchParams(o); if (!('page' in c)) n.delete('page'); for (const [k, v] of Object.entries(c)) if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true });
  const all = useMemo(() => d?.rows ?? [], [d]); const defs = d?.steps ?? [];
  // المؤشرات تتبع مرشحات الكلية والسنة والاختصاص، لا مرشح الحالة نفسه.
  const base = useMemo(() => all.filter((t) => (!college || t.collegeId === college) && (!specialty || t.specialty === specialty) && (!level || String(t.yearLevel) === level)), [all, college, specialty, level]);
  const rows = useMemo(() => base.filter((t) => (!state || t.state === state) && (!q || matches(q, t.teacherName, t.courseName, t.courseCode, t.specialty))), [base, state, q]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE)); const at = Math.min(page, pages); const shown = rows.slice((at - 1) * PAGE, at * PAGE);
  const steps = base.flatMap((t) => t.steps); const n = (s: string) => base.filter((t) => t.state === s).length; const ops = (s: string) => steps.filter((x) => x.state === s).length; const due = ops('DONE') + ops('DONE_LATE') + ops('LATE'); const rate = due ? Math.round((ops('DONE') / due) * 100) : null;
  const late = steps.filter((s) => s.lateDays > 0); const avg = late.length ? Math.round((late.reduce((a, s) => a + s.lateDays, 0) / late.length) * 10) / 10 : 0; const share = (x: number) => (base.length ? Math.round((x / base.length) * 100) : 0);
  const lateBy = defs.map((f) => ({ label: f.label, count: base.filter((t) => t.steps.some((s) => s.kind === f.key && s.state === 'LATE')).length })).filter((x) => x.count).sort((a, b) => b.count - a.count);
  const refresh = () => { reload(); setVersion((x) => x + 1); }; const focus = rows.find((t) => t.id === focusId) ?? shown[0]; const editable = rows.filter((t) => t.canUpdate); const chosen = editable.filter((t) => picked.has(t.id));
  const toggleState = (s: string) => put({ state: state === s ? '' : s }); const openTrack = (t: Track) => navigate(`/exams/tracking/${t.id}`, { state: { back: `?${params}` } });
  const add = async () => { setBusy(true); await fb.run(async () => { const r = await call<{ added: number; existing: number; withoutTeacher: number }>('post', `${BASE}/tracks/import`, { termId, collegeId: college || undefined }); fb.setOk(tr('coursesAdded', { added: r.added, v1: r.existing ? tr('alreadyThere', { existing: r.existing }) : '', v2: r.withoutTeacher ? ` ${tr('withoutAnInstructorWereNotAdded', { withoutTeacher: r.withoutTeacher })}` : '' })); refresh(); }); setBusy(false); };
  const cell = (t: Track, k: string) => t.steps.find((s) => s.kind === k)!; const query = `${scopeQuery}${college ? `&collegeId=${college}` : ''}${specialty ? `&specialty=${encodeURIComponent(specialty)}` : ''}${level ? `&yearLevel=${level}` : ''}`;
  const colleges = [...new Map(all.filter((t) => t.collegeId).map((t) => [t.collegeId!, t.collegeName ?? '—']))]; const scope = joinList([term?.label ?? tr('academicYear', { year }), colleges.find(([k]) => k === college)?.[1], specialty, level && tr('year2', { v0: yearName(Number(level)) })].filter(Boolean));
  const exportAll = async () => { setBusy(true); await fb.run(async () => exportReport((await apiClient.get<Report>(`${BASE}/report?${query}`)).data, scope)); setBusy(false); };
  return (
    <Box dir={dir}>
      <BoardBanner title={tr('examOperationsFollowUpLog')} description={tr('closeFollowUpOfTheStages')} icon={<FactCheckRoundedIcon />} />
      {(termErr || err) && <Alert inline severity="error">{termErr || err}</Alert>}{fb.node}
      {terms && !first && <Alert inline severity="info">{tr('thereIsNoUniversityTermYet')}</Alert>}
      {!termErr && !err && (!terms || (first && !d)) && <Busy />}
      {terms && first && d && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <Box sx={{ display: 'grid', gap: { xs: 1.25, md: 1.5 }, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(5, minmax(0, 1fr))' } }}>
            <BoardTile label={tr('complianceRate')} value={rate === null ? '—' : `${rate}%`} hint={rate === null ? tr('noOperationIsDueYet') : undefined} icon={<EventAvailableRoundedIcon />} tone="blue" />
            <BoardTile label={tr('beingFollowedUp')} value={n('FOLLOW')} icon={<HourglassBottomRoundedIcon />} tone="gold" active={state === 'FOLLOW'} onClick={() => toggleState('FOLLOW')} />
            <BoardTile label={tr('overdue')} value={n('LATE')} icon={<AccessTimeRoundedIcon />} tone="red" active={state === 'LATE'} onClick={() => toggleState('LATE')} />
            <BoardTile label={tr('completedOnTime')} value={n('DONE')} icon={<CheckCircleRoundedIcon />} tone="green" active={state === 'DONE'} onClick={() => toggleState('DONE')} />
            <BoardTile label={tr('totalCourses')} value={base.length} icon={<MenuBookRoundedIcon />} tone="navy" onClick={() => put({ state: '' })} />
          </Box>
          <Block>
            <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', flexWrap: 'wrap' }}>
              <Tabs value={tab} onChange={(_, v: string) => put({ tab: v === 'list' ? '' : v })} sx={{ flex: 1, minWidth: 260 }}><Tab value="list" label={tr('courseLog')} sx={{ fontWeight: 700 }} /><Tab value="reports" label={tr('reportsAndStatistics')} sx={{ fontWeight: 700 }} /></Tabs>
              <TermPick whole terms={terms} year={year} termId={termId} onChange={(y, t) => { put({ year: y, term: t, college: '', specialty: '', level: '' }); setPicked(new Set()); }} />
            </Box>
            <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', flexWrap: 'wrap', '& > .MuiTextField-root': { flex: '1 1 150px', minWidth: 140 } }}>
              {tab === 'list' && <Search label={tr('searchByInstructorOrCourse2')} onChange={(v) => { if (v !== q) { setQ(v); put({}); } }} />}
              <Pick label={tr('college')} value={college} onChange={(v) => put({ college: v, specialty: '' })} options={colleges} />
              <Pick label={tr('yearOfStudy')} value={level} onChange={(v) => put({ level: v })} options={[...new Set(all.map((t) => t.yearLevel).filter((y): y is number => Boolean(y)))].sort((a, b) => a - b).map((y) => [String(y), yearName(y)])} />
              <Pick label={tr('specialty')} value={specialty} onChange={(v) => put({ specialty: v })} options={texts(all.filter((t) => !college || t.collegeId === college).map((t) => t.specialty))} />
              {tab === 'list' && <Pick label={tr('status')} value={state} onChange={(v) => put({ state: v })} options={STATES} />}
              <Button variant="contained" startIcon={<RefreshRoundedIcon />} onClick={refresh}>{tr('refresh')}</Button>
            </Box>
          </Block>
          {tab === 'reports' ? <ReportTab query={query} scope={scope} version={version} /> : (
            <>
              <Block title={tr('courses3', { count: rows.length })} action={<>
                {d.canImport && termId && !term?.locked && <Button size="small" variant="outlined" disabled={busy} onClick={() => void add()}>{college ? tr('addTheCollegeCourses') : tr('addTheSemesterCourses')}</Button>}
                {chosen.length > 0 && <Button size="small" variant="contained" onClick={() => setBulk(true)}>{tr('setForSeveralCourses', { count: chosen.length })}</Button>}
                <Export title={tr('examOperationsFollowUpLog2', { scope })} heads={[tr('college'), tr('year'), tr('specialty'), tr('instructor2'), tr('course2'), ...defs.flatMap((f) => [tr('date3', { label: f.label }), tr('completed', { label: f.label })]), tr('status')]} rows={() => rows.map((t) => [t.collegeName ?? '', yearName(t.yearLevel), t.specialty ?? '', t.teacherName, t.courseName, ...t.steps.flatMap((s) => (s.skipped ? [tr('notRequired'), '—'] : [dmy(s.dueDate), dmy(s.doneDate)])), stateText(t)])} />
              </>}>
                <BoardTable>
                <Grid heads={[...(editable.length ? [<Checkbox key="all" size="small" slotProps={{ input: { 'aria-label': tr('selectAllCoursesShownInThe') } }} checked={chosen.length === editable.length} indeterminate={chosen.length > 0 && chosen.length < editable.length} onChange={(e) => setPicked(new Set(e.target.checked ? editable.map((t) => t.id) : []))} />] : []), tr('no'), tr('college'), tr('year'), tr('specialty'), tr('instructor2'), tr('course2'), ...[[tr('model'), tr('questions1')], [tr('model'), tr('questions2')], [tr('key'), tr('marking1')], [tr('key'), tr('marking2')]].map(([x, y]) => <span key={y}>{x}<br />{y}</span>), tr('papers'), tr('objections'), tr('gradeRecordingCommittee'), tr('status'), tr('actions2')]} count={shown.length} empty={all.length ? tr('thereAreNoMatchingCourses') : d.canImport ? tr('thereAreNoCoursesYetUse') : tr('thereAreNoCoursesInThe')}>
                  {shown.map((t, i) => (
                    <tr key={t.id} onClick={() => setFocusId(t.id)} style={{ cursor: 'pointer', background: focus?.id === t.id ? '#F3F7FC' : undefined }}>
                      {editable.length > 0 && <td onClick={(e) => e.stopPropagation()}><Checkbox size="small" slotProps={{ input: { 'aria-label': tr('select', { courseName: t.courseName, teacherName: t.teacherName }) } }} disabled={!t.canUpdate} checked={picked.has(t.id)} onChange={(e) => setPicked((o) => { const s = new Set(o); if (e.target.checked) s.add(t.id); else s.delete(t.id); return s; })} /></td>}
                      <td>{(at - 1) * PAGE + i + 1}</td><td>{t.collegeName ?? '—'}</td><td><YearChip year={t.yearLevel} /></td><td>{joinList([t.specialty, t.studyTrack].filter(Boolean)) || '—'}</td><td>{t.teacherName}</td><td><b>{t.courseName}</b></td>
                      {['QUESTIONS_1', 'QUESTIONS_2', 'KEY_1', 'KEY_2'].map((k) => <td key={k}><StageCell step={cell(t, k)} /></td>)}
                      <td><StageCell label={tr('handOver')} step={cell(t, 'PAPERS_OUT')} /><StageCell label={tr('receive')} step={cell(t, 'PAPERS_IN')} /></td><td><StageCell step={cell(t, 'OBJECTIONS')} /></td><td><StageCell label={tr('handOver')} step={cell(t, 'COMMITTEE_IN')} /><StageCell label={tr('receive')} step={cell(t, 'COMMITTEE_OUT')} /></td>
                      <td><StateChip track={t} /></td><td style={{ position: 'sticky', insetInlineEnd: 0, background: focus?.id === t.id ? '#F3F7FC' : '#fff' }}><Button size="small" variant="contained" startIcon={<VisibilityRoundedIcon />} onClick={(e) => { e.stopPropagation(); openTrack(t); }}>{tr('details')}</Button></td>
                    </tr>
                  ))}
                </Grid>
                </BoardTable>
                <Pager page={at} pages={pages} total={rows.length} onChange={(p) => put({ page: String(p) })} />
                <Note>{tr('aDateWithACheckMark')}</Note>
              </Block>
              {base.length > 0 && (
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) minmax(0, 2.4fr) minmax(0, 1.9fr)' } }}>
                  <BoardCard title={tr('importantNotes')} tone="gold" icon={<ErrorRoundedIcon />} foot={<Button fullWidth variant="contained" startIcon={<FileDownloadRoundedIcon />} disabled={busy} onClick={() => void exportAll()}>{tr('exportTheReport')}</Button>}>
                    <Box component="ul" sx={{ m: 0, paddingInlineStart: 2, paddingInlineEnd: 0, display: 'grid', gap: 0.75, fontSize: 13 }}>
                      {lateBy.slice(0, 4).map((x) => <li key={x.label}>{tr('in2', { v0: x.count === 1 ? tr('oneCourseIsOverdue') : x.count === 2 ? tr('twoCoursesAreOverdue') : tr('coursesAreOverdue', { count: x.count }), label: x.label })}</li>)}
                      {avg > 0 && <li>{tr('overallAverageDelayDay', { count: avg })}</li>}{n('NO_DATE') > 0 && <li>{tr('coursesWhoseDatesHaveNotBeen', { v0: n('NO_DATE') })}</li>}{!lateBy.length && <li>{tr('thereAreNoOverdueOperations')}</li>}
                    </Box>
                  </BoardCard>
                  <BoardCard title={focus ? tr('followUpDetailsOfCourse', { courseName: focus.courseName }) : tr('followUpDetails')} icon={<DescriptionRoundedIcon />}>{focus ? <PhaseLine track={focus} /> : <Note>{tr('chooseACourseFromTheTable')}</Note>}</BoardCard>
                  <BoardCard title={tr('quickStatistics')} icon={<BarChartRoundedIcon />}><Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(92px, 1fr))', gap: 1 }}><RingBox value={100} text={base.length} label={tr('totalCourses')} tone="navy" /><RingBox value={share(n('FOLLOW'))} text={n('FOLLOW')} label={tr('beingFollowedUp')} tone="blue" /><RingBox value={share(n('LATE'))} text={`${share(n('LATE'))}%`} label={tr('overdue')} tone="red" /><RingBox value={rate ?? 0} text={rate === null ? '—' : `${rate}%`} label={tr('overallCompliance')} tone="green" /></Box></BoardCard>
                </Box>
              )}
            </>
          )}
        </Box>
      )}
      {bulk && d && <FormDialog title={tr('setForSeveralCourses', { count: chosen.length })} note={tr('appliedToAllSelectedCoursesAnd')}
        fields={[{ key: 'kind', label: tr('operation'), type: 'select', none: null, options: defs.map((f) => [f.key, f.label]) }, { key: 'what', label: tr('whatDoYouWantToSet'), type: 'select', none: null, options: [['dueDate', tr('setDate')], ['doneDate', tr('completionDate')], ['skipped', tr('theOperationIsNotRequired')]] }, { key: 'date', label: tr('date'), type: 'date', show: (v) => v.what !== 'skipped' }, { key: 'reason', label: tr('reason'), type: 'area' }]}
        initial={{ kind: defs[0]?.key ?? '', what: 'dueDate', date: '', reason: '' }} onClose={() => setBulk(false)} saveLabel={tr('apply')}
        onSave={async (v) => { if (v.what !== 'skipped' && !v.date) throw { response: { data: { message: tr('setTheDate') } } }; const r = await call<{ changed: number }>('post', `${BASE}/tracks/save`, { ids: chosen.map((t) => t.id), changes: [{ kind: v.kind, [String(v.what)]: v.what === 'skipped' ? true : v.date }], reason: v.reason ?? '' }); fb.setOk(tr('theChangeWasAppliedNumberOf', { changed: r.changed })); setPicked(new Set()); refresh(); }} />}
    </Box>
  );
}
