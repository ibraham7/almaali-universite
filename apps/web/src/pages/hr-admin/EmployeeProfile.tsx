import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Chip, Tab, Tabs, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { apiClient } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { AsyncPick, Bar, Block, Busy, FormDialog, Grid, HrFiles, Info, Note, type Field } from './HrKit';
import { useFeedback } from './useFeedback';
import { active, CATEGORY, EFFECT_TINT, query, send, useGet, type CareerRecord, type HrOptions, type Profile, type Qualification, type Values, type Hit } from './hrApi';
import { EmployeeAudit } from './AuditTab';
import { cleanEmployee, employeeFields } from './employeeFields';
import { DecisionsPanel } from './DecisionsTab';
import { ContractsPanel } from './ContractsTab';
import { BalancesPanel } from './LeavesTab';

const GENDER: Record<string, string> = { MALE: tr('male'), FEMALE: tr('female') }; const MARITAL: Record<string, string> = { SINGLE: tr('single'), MARRIED: tr('married'), DIVORCED: tr('divorced'), WIDOWED: tr('widowed') };
const ACCOUNT: Record<string, string> = { ACTIVE: tr('active2'), SUSPENDED: tr('suspended'), INACTIVE: tr('disabled'), LOCKED: tr('locked'), PENDING: tr('waitingForActivation') };
const s = (v: unknown) => (typeof v === 'string' ? v : null);

// بطاقتا المعلومات والمؤهلات: يستعملهما ملف الموظف وصفحة «ملفي الوظيفي».
export function ProfileInfo({ p }: { p: Profile }) {
  return (
    <>
      <Block title={tr('personalData')}><Info items={[[tr('fathersName'), s(p.fatherName)], [tr('mothersName'), s(p.motherName)], [tr('nationalIdNumber'), s(p.nationalId)], [tr('nationality'), tTerm(s(p.nationality))], [tr('gender'), GENDER[p.gender ?? '']], [tr('maritalStatus'), MARITAL[String(p.maritalStatus)]], [tr('dateOfBirth'), p.birthDate], [tr('placeOfBirth'), tTerm(s(p.birthPlace))], [tr('phone'), s(p.phone)], [tr('email'), s(p.email)], [tr('address'), s(p.address)], [tr('forEmergencies'), s(p.emergencyContact)]]} /></Block>
      <Block title={tr('jobDetails')}><Info items={[[tr('employeeNumber'), p.number], [tr('category'), CATEGORY[p.category]], [tr('classification'), tTerm(p.names.classification)], [tr('jobTitle'), tTerm(p.names.jobTitle)], [tr('college'), p.college?.nameAr], [tr('department'), p.department?.nameAr], [tr('administration'), tTerm(p.names.unit)], [tr('directManager'), p.manager?.fullName], [tr('appointmentDate'), p.hireDate], [tr('startOfWorkDate'), p.startDate], [tr('endOfServiceDate'), p.endDate], [tr('workingHoursSchedule'), p.schedule?.nameAr ?? tr('basedOnTheirCategory')]]} /></Block>
    </>
  );
}
export function ProfileAcademic({ p, edit }: { p: Profile; edit?: { q: (x: Qualification | null) => void; r: (x: CareerRecord | null) => void; delQ: (x: Qualification) => void; delR: (x: CareerRecord) => void } }) {
  return (
    <>
      {p.category === 'ACADEMIC' && <Block title={tr('rankAndSpecialization')}><Info items={[[tr('academicRank'), tTerm(p.names.rank)], [tr('generalSpecialization'), p.generalSpecialty], [tr('exactSpecialization'), p.fineSpecialty], [tr('ownTeachingLoad'), p.quotaHours === null ? tr('basedOnTheRank') : tr('hour', { count: p.quotaHours })]]} /></Block>}
      <Block title={tr('qualificationsAndCertificates')} action={edit && <Button size="small" variant="outlined" onClick={() => edit.q(null)}>{tr('addAQualification')}</Button>}>
        <Grid heads={[tr('qualification'), tr('certificate'), tr('specialization'), tr('awardedBy'), tr('dateAwarded'), tr('rating'), ...(edit ? [''] : [])]} count={p.qualifications.length} empty={tr('thereAreNoRecordedQualifications')}>
          {p.qualifications.map((q) => <tr key={q.id}><td>{tTerm(q.degree) ?? '—'}</td><td>{q.title}</td><td>{[q.generalSpecialty, q.fineSpecialty].filter(Boolean).join(' / ') || '—'}</td><td>{joinList([q.institution, q.country].filter(Boolean)) || '—'}</td><td>{q.grantedAt ?? '—'}</td><td>{tTerm(q.grade) ?? '—'}</td>{edit && <td><Button size="small" onClick={() => edit.q(q)}>{tr('edit')}</Button><Button size="small" color="error" onClick={() => edit.delQ(q)}>{tc('delete')}</Button></td>}</tr>)}
        </Grid>
      </Block>
      <Block title={tr('experienceSkillsResearchAndCourses')} action={edit && <Button size="small" variant="outlined" onClick={() => edit.r(null)}>{tr('addARecord')}</Button>}>
        <Grid heads={[tr('type'), tr('recordTitle'), tr('organization'), tr('from'), tr('to'), tr('details2'), ...(edit ? [''] : [])]} count={p.records.length} empty={tr('thereAreNoRecords')}>
          {p.records.map((r) => <tr key={r.id}><td>{r.kindLabel}</td><td>{r.title}</td><td>{r.organization ?? '—'}</td><td>{r.fromDate ?? '—'}</td><td>{r.toDate ?? (r.fromDate ? tr('ongoing') : '—')}</td><td>{r.details ?? ''}</td>{edit && <td><Button size="small" onClick={() => edit.r(r)}>{tr('edit')}</Button><Button size="small" color="error" onClick={() => edit.delR(r)}>{tc('delete')}</Button></td>}</tr>)}
        </Grid>
      </Block>
    </>
  );
}

export default function EmployeeProfile({ id, o, can, onBack, onOpen }: { id: string; o: HrOptions; can: (k: string) => boolean; onBack: () => void; onOpen: (id: string) => void }) {
  const { data: p, err, reload } = useGet<Profile>(`/employees/${id}`); const [tab, setTab] = useState('info'); const fb = useFeedback(); const { user } = useAuth();
  const [form, setForm] = useState<{ kind: 'edit' } | { kind: 'q'; row: Qualification | null } | { kind: 'r'; row: CareerRecord | null } | null>(null); const [link, setLink] = useState<'account' | 'teacher' | null>(null); const [hit, setHit] = useState<Hit | null>(null);
  const manage = can('hr.employees.manage');
  if (err) return <Box><Button onClick={onBack}>{tr('backToTheList')}</Button><Alert severity="error" inline>{err}</Alert></Box>;
  if (!p) return <Busy />;
  const act = async (fn: () => Promise<unknown>, done: string) => { if (await fb.run(fn, done)) reload(); };
  const tabs: Array<[string, string]> = [['info', tr('data')], ['academic', tr('qualificationsAndExperience')], ...(can('hr.contracts.view') ? [['jobs', tr('decisionsAndContracts')] as [string, string]] : []), ...(can('hr.leaves.view') ? [['leaves', tr('leaveBalances')] as [string, string]] : []), ['files', tr('attachments')], ['account', tr('loginAccount')], ...(can('hr.audit.view') ? [['log', tr('fileLog')] as [string, string]] : [])];
  const qFields: Field[] = [{ key: 'degreeId', label: tr('qualification'), type: 'select', options: active(o, 'DEGREE', form?.kind === 'q' ? form.row?.degreeId : null) }, { key: 'title', label: tr('certificateName'), help: tr('examplePhdInSoftwareEngineering') }, { key: 'generalSpecialty', label: tr('generalSpecialization') }, { key: 'fineSpecialty', label: tr('exactSpecialization') }, { key: 'institution', label: tr('universityOrAwardingBody') }, { key: 'country', label: tr('country') }, { key: 'grantedAt', label: tr('dateAwarded'), type: 'date' }, { key: 'grade', label: tr('rating') }, { key: 'note', label: tr('notes'), type: 'area' }];
  const rFields: Field[] = [{ key: 'kind', label: tr('type'), type: 'select', options: Object.entries(o.recordKinds), none: null }, { key: 'title', label: tr('recordTitle') }, { key: 'organization', label: tr('organization'), full: true }, { key: 'fromDate', label: tr('from'), type: 'date' }, { key: 'toDate', label: tr('to'), type: 'date' }, { key: 'details', label: tr('details2'), type: 'area' }];
  const isAdmin = user?.role === 'SYSTEM_ADMIN' || user?.role === 'SUPER_ADMIN';
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}
      <Block>
        <Bar>
          <Button onClick={onBack}>{tr('backToTheList')}</Button>
          <Typography component="h2" sx={{ fontWeight: 800, fontSize: 19 }}>{p.fullName}</Typography><Chip size="small" label={tTerm(p.names.status) ?? '—'} color={EFFECT_TINT[p.effect]} /><Note>{[p.number, CATEGORY[p.category], tTerm(p.names.jobTitle) ?? tTerm(p.names.classification)].filter(Boolean).join(' — ')}</Note>
          <Box sx={{ flex: 1 }} />{p.manager && <Button size="small" onClick={() => onOpen(p.manager!.id)}>{tr('directManagersFile')}</Button>}{manage && <Button variant="contained" onClick={() => setForm({ kind: 'edit' })}>{tr('editTheFile')}</Button>}
        </Bar>
        <Tabs value={tab} onChange={(_, v: string) => setTab(v)} variant="scrollable" allowScrollButtonsMobile>{tabs.map(([k, l]) => <Tab key={k} value={k} label={l} />)}</Tabs>
      </Block>
      {tab === 'info' && <><ProfileInfo p={p} />{s(p.note) && <Block title={tr('notes')}><Typography sx={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{s(p.note)}</Typography></Block>}</>}
      {tab === 'academic' && <ProfileAcademic p={p} edit={manage ? { q: (row) => setForm({ kind: 'q', row }), r: (row) => setForm({ kind: 'r', row }), delQ: (x) => { if (window.confirm(tr('delete', { title: x.title }))) void act(() => send('delete', `/employees/${id}/qualifications/${x.id}`), tr('theQualificationWasDeleted')); }, delR: (x) => { if (window.confirm(tr('delete', { title: x.title }))) void act(() => send('delete', `/employees/${id}/records/${x.id}`), tr('theRecordWasDeleted')); } } : undefined} />}
      {tab === 'jobs' && <><DecisionsPanel o={o} can={can} employee={{ id, name: p.fullName }} onChanged={reload} /><ContractsPanel o={o} can={can} employee={{ id, name: p.fullName }} /></>}
      {tab === 'leaves' && <BalancesPanel can={can} employee={{ id, name: p.fullName }} />}
      {tab === 'files' && <Block title={tr('fileAttachments')}><HrFiles kind="employees" id={id} canEdit={manage} /></Block>}
      {tab === 'account' && (
        <>
          <Block title={tr('loginAccount')}>
            <Note>{tr('theEmploymentFileIsSeparateFrom')}</Note>
            {p.user ? <Info items={[[tr('nameOnTheAccount'), p.user.displayName], [tr('username'), p.user.username], [tr('accountType'), p.user.role.name], [tr('accountStatus'), <Chip key="c" size="small" label={ACCOUNT[p.user.status] ?? tr('inactive')} color={p.user.status === 'ACTIVE' ? 'success' : 'warning'} />], [tr('lastSignIn'), p.user.lastLoginAt ? p.user.lastLoginAt.slice(0, 10) : tr('notSignedInYet')]]} /> : <Typography sx={{ fontSize: 14 }}>{tr('noAccountIsLinkedToThis')}</Typography>}
            <Bar>
              {can('hr.accounts.manage') && <Button variant="outlined" onClick={() => { setHit(null); setLink(link === 'account' ? null : 'account'); }}>{p.user ? tr('linkToAnotherAccount') : tr('linkToAnExistingAccount')}</Button>}
              {can('hr.accounts.manage') && p.user && <Button color="error" onClick={() => { if (window.confirm(tr('unlinkTheAccountFromTheFile'))) void act(() => send('put', `/employees/${id}/account`, { userId: null }), tr('unlinked')); }}>{tr('unlink')}</Button>}
              {isAdmin && p.user && p.user.id !== user?.id && <Button color={p.user.status === 'ACTIVE' ? 'warning' : 'success'} onClick={() => { const on = p.user!.status !== 'ACTIVE'; if (window.confirm(on ? tr('activateTheLoginAccount') : tr('turnOffTheLoginAccountThe'))) void act(() => apiClient.patch(`/users/${p.user!.id}/status`, { status: on ? 'ACTIVE' : 'SUSPENDED' }), on ? tr('theAccountWasActivated') : tr('theAccountWasTurnedOff')); }}>{p.user.status === 'ACTIVE' ? tr('turnOffTheAccount') : tr('activateTheAccount')}</Button>}
            </Bar>
            {link === 'account' && <Bar><Box sx={{ flex: 1, minWidth: 240 }}><AsyncPick label={tr('searchForTheAccountOwnersName')} min={2} value={hit} onChange={setHit} find={async (q) => (await apiClient.get<Array<{ id: string; name: string; username: string | null; role: string }>>(`/hr/accounts/search${query({ q })}`)).data.map((u) => ({ id: u.id, name: u.name, hint: [u.username, u.role].filter(Boolean).join(' — ') }))} /></Box><Button variant="contained" disabled={!hit} onClick={() => { void act(() => send('put', `/employees/${id}/account`, { userId: hit!.id }), tr('theAccountWasLinked')); setLink(null); }}>{tr('link')}</Button></Bar>}
          </Block>
          {p.category === 'ACADEMIC' && (
            <Block title={tr('linkToTheInstructorRecord')}>
              <Note>{tr('linkingToTheInstructorRecordMakes')}</Note>
              <Typography sx={{ fontSize: 14 }}>{p.teacher ? tr('linkedToInstructor', { name: p.teacher.name }) : tr('notLinked')}</Typography>
              {manage && <Bar><Button variant="outlined" onClick={() => { setHit(null); setLink(link === 'teacher' ? null : 'teacher'); }}>{p.teacher ? tr('changeTheInstructor') : tr('linkToAnInstructor')}</Button>{p.teacher && <Button color="error" onClick={() => { if (window.confirm(tr('unlinkTheirSectionsWillNoLonger'))) void act(() => send('put', `/employees/${id}/teacher`, { teacherId: null }), tr('unlinked')); }}>{tr('unlink')}</Button>}</Bar>}
              {link === 'teacher' && <Bar><Box sx={{ flex: 1, minWidth: 240 }}><AsyncPick label={tr('searchForTheInstructorsName')} value={hit} onChange={setHit} find={async (q) => (await apiClient.get<Array<{ id: string; name: string; specialization: string | null }>>(`/hr/teachers/search${query({ q })}`)).data.map((t) => ({ id: t.id, name: t.name, hint: t.specialization }))} /></Box><Button variant="contained" disabled={!hit} onClick={() => { void act(() => send('put', `/employees/${id}/teacher`, { teacherId: hit!.id }), tr('theInstructorWasLinked')); setLink(null); }}>{tr('link')}</Button></Bar>}
            </Block>
          )}
        </>
      )}
      {tab === 'log' && <EmployeeAudit id={id} />}
      {form?.kind === 'edit' && <FormDialog wide title={tr('editTheFileOf', { fullName: p.fullName })} fields={employeeFields(o, p as Values)} initial={{ ...p, managerIdName: p.manager?.fullName }} onClose={() => setForm(null)} onSave={async (v) => { await send('patch', `/employees/${id}`, cleanEmployee(o, v)); fb.setOk(tr('theFileWasSaved')); reload(); }} />}
      {form?.kind === 'q' && <FormDialog title={form.row ? tr('editAQualification') : tr('addAQualification')} fields={qFields} initial={{ ...form.row }} onClose={() => setForm(null)} onSave={async (v) => { await send(form.row ? 'put' : 'post', `/employees/${id}/qualifications${form.row ? `/${form.row.id}` : ''}`, v); reload(); }} />}
      {form?.kind === 'r' && <FormDialog title={form.row ? tr('editARecord') : tr('addARecord')} fields={rFields} initial={form.row ? { ...form.row } : { kind: 'TEACHING' }} onClose={() => setForm(null)} onSave={async (v) => { await send(form.row ? 'put' : 'post', `/employees/${id}/records${form.row ? `/${form.row.id}` : ''}`, v); reload(); }} />}
    </Box>
  );
}
