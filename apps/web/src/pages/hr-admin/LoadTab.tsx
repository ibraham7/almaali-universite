import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Chip, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Bar, Block, Busy, Export, FormDialog, Grid, Info, Note, Pick, Search, Tag, type Field } from './HrKit';
import { useFeedback } from './useFeedback';
import { active, fmt, LOAD_STATE, query, send, useGet, type HrOptions, type LoadRow, type LoadView, termName } from './hrApi';

// تفصيل عبء عضو واحد: الشعب المحسوبة تلقائياً ثم التكليفات الأخرى. يستعمله المدرّس في «ملفي الوظيفي» للعرض فقط.
export function LoadDetails({ row, onHours, onEdit, onDelete }: { row: LoadRow; onHours?: (s: LoadRow['sections'][number]) => void; onEdit?: (m: LoadRow['manual'][number]) => void; onDelete?: (m: LoadRow['manual'][number]) => void }) {
  const edit = Boolean(onHours);
  return (
    <Grid heads={[tr('courseOrAssignment'), tr('source'), tr('hours'), ...(edit ? [''] : [])]} count={row.sections.length + row.manual.length} empty={tr('thereAreNoSectionsOrAssignments')}>
      {row.sections.map((s) => <tr key={s.id}><td>{tTerm(s.title)}</td><td>{s.overridden ? tr('editedManuallyAutomaticCalculation', { auto: fmt(s.auto) }) : s.basis === 'SLOTS' ? tr('fromLectureTimes') : tr('fromCreditHoursNoTimesYet')}{s.shared && <> <Chip size="small" label={tr('jointLectureCountedOnce')} /></>}</td><td><b>{fmt(s.hours)}</b></td>{edit && <td><Button size="small" onClick={() => onHours?.(s)}>{tr('editTheHours')}</Button></td>}</tr>)}
      {row.manual.map((m) => <tr key={m.id}><td>{tTerm(m.title)}</td><td>{m.fromTimetable ? tr('fromTheWeeklySchedule') : tTerm(m.type) ?? tr('extraAssignment')}{!m.fromTimetable && m.note ? ` — ${m.note}` : ''}</td><td><b>{fmt(m.hours)}</b></td>{edit && <td><Button size="small" onClick={() => onEdit?.(m)}>{tr('edit')}</Button><Button size="small" color="error" onClick={() => onDelete?.(m)}>{tc('delete')}</Button></td>}</tr>)}
    </Grid>
  );
}

export default function LoadTab({ o, can }: { o: HrOptions; can: (k: string) => boolean }) {
  const [termId, setTermId] = useState(''); const [collegeId, setCollegeId] = useState(''); const [search, setSearch] = useState(''); const [state, setState] = useState(''); const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<{ row: LoadRow; section?: LoadRow['sections'][number]; manual?: LoadRow['manual'][number] } | null>(null); const fb = useFeedback();
  const { data, err, reload } = useGet<LoadView>(`/load${query({ termId, collegeId, search })}`); const term = data?.term; const archived = o.terms.find((t) => t.id === term?.id)?.status === 'ARCHIVED'; const manage = can('hr.load.manage') && Boolean(term) && !archived;
  const rows = (data?.rows ?? []).filter((r) => !state || r.state === state); const open = rows.find((r) => r.employeeId === openId);
  const pull = async () => { if (!term || !window.confirm(tr('copyAssignmentHoursFromTheActive'))) return; await fb.run(async () => { const r = await send<{ teachers: number; assignments: number; skipped: number }>('post', '/load/from-timetable', { termId: term.id }); fb.setOk(r.teachers ? tr('assignmentsWereCopiedForInstructors', { assignments: r.assignments, teachers: r.teachers, v2: r.skipped ? ` ${tr('wereLeftOutBecauseTheyHave', { skipped: r.skipped })}` : '' }) : tr('noInstructorsInTheActiveSchedule')); }); reload(); };
  const fields: Field[] = form?.section ? [{ key: 'hours', label: tr('weeklyHours'), type: 'number', help: tr('leaveItEmptyToReturnTo') }, { key: 'note', label: tr('note') }] : [{ key: 'title', label: tr('courseOrAssignment'), full: true }, { key: 'typeId', label: tr('type'), type: 'select', options: active(o, 'LOAD_TYPE', form?.manual?.typeId) }, { key: 'hours', label: tr('weeklyHours'), type: 'number' }, { key: 'note', label: tr('note'), type: 'area' }];
  const diff = (r: LoadRow) => (r.state === 'NO_QUOTA' ? '—' : r.diff > 0 ? tr('up', { diff: fmt(r.diff) }) : r.diff < 0 ? tr('shortBy', { v0: fmt(-r.diff) }) : '0');
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{err && <Alert severity="error">{err}</Alert>}
      <Block>
        <Bar>
          <Pick label={tr('semester')} value={termId || term?.id || ''} onChange={(v) => { setTermId(v); setOpenId(null); }} options={o.terms.map((t) => [t.id, `${termName(t)}${t.status === 'ARCHIVED' ? ` ${tr('archived')}` : ''}`])} all={null} width={220} />
          <Pick label={tr('college')} value={collegeId} onChange={setCollegeId} options={o.colleges.map((c) => [c.id, tTerm(c.nameAr)])} /><Pick label={tr('loadState')} value={state} onChange={setState} options={Object.entries(LOAD_STATE).map(([k, v]) => [k, v[0]])} /><Search onChange={setSearch} />
          <Box sx={{ flex: 1 }} />{data && <Export title={tr('teachingLoad2', { v0: term ? ` — ${termName(term)}` : '' })} heads={[tr('name'), tr('rank'), tr('college'), tr('requiredLoad'), tr('hours'), tr('difference'), tr('state'), tr('courses')]} rows={() => rows.map((r) => [r.fullName, r.rank ?? '', r.college ?? '', r.quota ?? '', r.total, diff(r), LOAD_STATE[r.state][0], joinList([...r.sections, ...r.manual].map((x) => `${x.title} (${fmt(x.hours)})`))])} />}
          {manage && data?.timetable && <Button variant="outlined" onClick={() => void pull()}>{tr('copyFromTheWeeklySchedule')}</Button>}
        </Bar>
        <Note>{tr('hoursAreCalculatedAutomaticallyFromThe')}</Note>
        {data && !term && <Alert inline severity="info">{tr('thereIsNoOpenUniversitySemester')}</Alert>}
        {term && !term.linkedSemesters && <Alert inline severity="warning">{tr('thisSemesterIsNotLinkedTo')}</Alert>}
        {Boolean(data?.withoutFile.length) && <Alert inline severity="warning">{tr('theyHaveSectionsInThisSemester', { v0: joinList(data!.withoutFile.slice(0, 15)), v1: data!.withoutFile.length > 15 ? ` ${tr('andOthers', { v0: data!.withoutFile.length - 15 })}` : '' })}</Alert>}
      </Block>
      {open && (
        <Block title={tr('loadOf', { fullName: open.fullName })} action={<>{manage && <Button size="small" variant="contained" onClick={() => setForm({ row: open })}>{tr('addAnAssignment')}</Button>}<Button size="small" onClick={() => setOpenId(null)}>{tc('close')}</Button></>}>
          <Info items={[[tr('requiredLoad'), open.quota === null ? tr('notSpecified') : tr('hours2', { quota: fmt(open.quota), v1: open.quotaSource === 'OWN' ? ` ${tr('theirOwn')}` : '' })], [tr('total'), tr('hour', { count: fmt(open.total) })], [tr('difference'), diff(open)], [tr('inTheWeeklySchedule'), open.timetableHours ? tr('hour', { count: fmt(open.timetableHours) }) : '—']]} />
          {!open.linked && <Alert inline severity="info">{tr('theFileIsNotLinkedTo')}</Alert>}
          <LoadDetails row={open} {...(manage ? { onHours: (section) => setForm({ row: open, section }), onEdit: (manual) => setForm({ row: open, manual }), onDelete: (m) => { if (window.confirm(tr('delete', { title: tTerm(m.title) }))) void fb.run(() => send('delete', `/load/${m.id}`), tr('theAssignmentWasDeleted')).then(reload); } } : {})} />
        </Block>
      )}
      <Block>
        {!data && !err ? <Busy /> : <Grid heads={[tr('name'), tr('rank'), tr('collegeAndDepartment'), tr('numberOfAssignments'), tr('requiredLoad'), tr('hours'), tr('difference'), tr('state'), '']} count={rows.length} empty={tr('noAcademicStaffMatchTheseConditions')}>
          {rows.map((r) => <tr key={r.employeeId}><td><b>{r.fullName}</b></td><td>{tTerm(r.rank) ?? '—'}</td><td>{[r.college, tTerm(r.department)].filter(Boolean).join(' — ') || '—'}</td><td>{r.sections.length + r.manual.length}</td><td>{fmt(r.quota)}</td><td><b>{fmt(r.total)}</b></td><td>{diff(r)}</td><td><Tag of={r.state} map={LOAD_STATE} /></td><td><Button size="small" onClick={() => { setOpenId(r.employeeId); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{tr('details3')}</Button></td></tr>)}
        </Grid>}
        {rows.length > 0 && <Typography sx={{ fontSize: 13 }}>{tr('totalHours2')} <b>{fmt(rows.reduce((a, r) => a + r.total, 0))}</b></Typography>}
      </Block>
      {form && term && <FormDialog title={form.section ? tr('hoursOf', { title: tTerm(form.section.title) }) : form.manual ? tr('editAnAssignment') : tr('extraAssignmentFor', { fullName: form.row.fullName })} fields={fields} initial={form.section ? { hours: form.section.overridden ? form.section.hours : '' } : { ...form.manual }} onClose={() => setForm(null)}
        onSave={async (v) => { const base = { employeeId: form.row.employeeId, termId: term.id }; if (form.section) await send('put', '/load/override', { ...base, sectionId: form.section.id, ...v }); else if (form.manual) await send('put', `/load/${form.manual.id}`, v); else await send('post', '/load', { ...base, ...v }); reload(); }} />}
    </Box>
  );
}
