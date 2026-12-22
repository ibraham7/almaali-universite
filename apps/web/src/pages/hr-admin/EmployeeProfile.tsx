import { useState } from 'react';
import { Box, Button, Chip, Tab, Tabs, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { apiClient } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { AsyncPick, Bar, Block, Busy, FormDialog, Grid, HrFiles, Info, Note, type Field } from './HrKit';
import { useFeedback } from './useFeedback';
import { active, changeText, CATEGORY, EFFECT_TINT, query, send, useGet, type AuditView, type CareerRecord, type HrOptions, type Profile, type Qualification, type Values, type Hit } from './hrApi';
import { actionLabel } from '../supervisor/auditLabels';
import { cleanEmployee, employeeFields } from './employeeFields';
import { DecisionsPanel } from './DecisionsTab';
import { ContractsPanel } from './ContractsTab';
import { BalancesPanel } from './LeavesTab';

const GENDER: Record<string, string> = { MALE: 'ذكر', FEMALE: 'أنثى' }; const MARITAL: Record<string, string> = { SINGLE: 'أعزب', MARRIED: 'متزوج', DIVORCED: 'مطلق', WIDOWED: 'أرمل' };
const ACCOUNT: Record<string, string> = { ACTIVE: 'فعّال', SUSPENDED: 'موقوف', INACTIVE: 'معطّل', LOCKED: 'مقفل', PENDING: 'بانتظار التفعيل' };
const s = (v: unknown) => (typeof v === 'string' ? v : null);

// بطاقتا المعلومات والمؤهلات: يستعملهما ملف الموظف وصفحة «ملفي الوظيفي».
export function ProfileInfo({ p }: { p: Profile }) {
  return (
    <>
      <Block title="البيانات الشخصية"><Info items={[['اسم الأب', s(p.fatherName)], ['اسم الأم', s(p.motherName)], ['الرقم الوطني', s(p.nationalId)], ['الجنسية', s(p.nationality)], ['الجنس', GENDER[p.gender ?? '']], ['الحالة الاجتماعية', MARITAL[String(p.maritalStatus)]], ['تاريخ الولادة', p.birthDate], ['مكان الولادة', s(p.birthPlace)], ['الهاتف', s(p.phone)], ['البريد الإلكتروني', s(p.email)], ['العنوان', s(p.address)], ['للطوارئ', s(p.emergencyContact)]]} /></Block>
      <Block title="البيانات الوظيفية"><Info items={[['الرقم الوظيفي', p.number], ['الفئة', CATEGORY[p.category]], ['التصنيف', p.names.classification], ['المسمى الوظيفي', p.names.jobTitle], ['الكلية', p.college?.nameAr], ['القسم', p.department?.nameAr], ['الإدارة', p.names.unit], ['المدير المباشر', p.manager?.fullName], ['تاريخ التعيين', p.hireDate], ['تاريخ المباشرة', p.startDate], ['تاريخ انتهاء الخدمة', p.endDate], ['نظام الدوام', p.schedule?.nameAr ?? 'حسب فئته']]} /></Block>
    </>
  );
}
export function ProfileAcademic({ p, edit }: { p: Profile; edit?: { q: (x: Qualification | null) => void; r: (x: CareerRecord | null) => void; delQ: (x: Qualification) => void; delR: (x: CareerRecord) => void } }) {
  return (
    <>
      {p.category === 'ACADEMIC' && <Block title="الرتبة والاختصاص"><Info items={[['الرتبة العلمية', p.names.rank], ['الاختصاص العام', p.generalSpecialty], ['الاختصاص الدقيق', p.fineSpecialty], ['النصاب الخاص', p.quotaHours === null ? 'حسب الرتبة' : `${p.quotaHours} ساعة`]]} /></Block>}
      <Block title="المؤهلات والشهادات" action={edit && <Button size="small" variant="outlined" onClick={() => edit.q(null)}>إضافة مؤهل</Button>}>
        <Grid heads={['المؤهل', 'الشهادة', 'الاختصاص', 'الجهة المانحة', 'تاريخ المنح', 'التقدير', ...(edit ? [''] : [])]} count={p.qualifications.length} empty="لا توجد مؤهلات مسجّلة.">
          {p.qualifications.map((q) => <tr key={q.id}><td>{q.degree ?? '—'}</td><td>{q.title}</td><td>{[q.generalSpecialty, q.fineSpecialty].filter(Boolean).join(' / ') || '—'}</td><td>{[q.institution, q.country].filter(Boolean).join('، ') || '—'}</td><td>{q.grantedAt ?? '—'}</td><td>{q.grade ?? '—'}</td>{edit && <td><Button size="small" onClick={() => edit.q(q)}>تعديل</Button><Button size="small" color="error" onClick={() => edit.delQ(q)}>حذف</Button></td>}</tr>)}
        </Grid>
      </Block>
      <Block title="الخبرات والأبحاث والدورات" action={edit && <Button size="small" variant="outlined" onClick={() => edit.r(null)}>إضافة سجل</Button>}>
        <Grid heads={['النوع', 'العنوان', 'الجهة', 'من', 'إلى', 'تفاصيل', ...(edit ? [''] : [])]} count={p.records.length} empty="لا توجد سجلات.">
          {p.records.map((r) => <tr key={r.id}><td>{r.kindLabel}</td><td>{r.title}</td><td>{r.organization ?? '—'}</td><td>{r.fromDate ?? '—'}</td><td>{r.toDate ?? (r.fromDate ? 'مستمر' : '—')}</td><td>{r.details ?? ''}</td>{edit && <td><Button size="small" onClick={() => edit.r(r)}>تعديل</Button><Button size="small" color="error" onClick={() => edit.delR(r)}>حذف</Button></td>}</tr>)}
        </Grid>
      </Block>
    </>
  );
}

export default function EmployeeProfile({ id, o, can, onBack, onOpen }: { id: string; o: HrOptions; can: (k: string) => boolean; onBack: () => void; onOpen: (id: string) => void }) {
  const { data: p, err, reload } = useGet<Profile>(`/employees/${id}`); const [tab, setTab] = useState('info'); const fb = useFeedback(); const { user } = useAuth();
  const [form, setForm] = useState<{ kind: 'edit' } | { kind: 'q'; row: Qualification | null } | { kind: 'r'; row: CareerRecord | null } | null>(null); const [link, setLink] = useState<'account' | 'teacher' | null>(null); const [hit, setHit] = useState<Hit | null>(null);
  const manage = can('hr.employees.manage');
  if (err) return <Box><Button onClick={onBack}>رجوع للقائمة</Button><Alert severity="error" inline>{err}</Alert></Box>;
  if (!p) return <Busy />;
  const act = async (fn: () => Promise<unknown>, done: string) => { if (await fb.run(fn, done)) reload(); };
  const tabs: Array<[string, string]> = [['info', 'البيانات'], ['academic', 'المؤهلات والخبرات'], ...(can('hr.contracts.view') ? [['jobs', 'القرارات والعقود'] as [string, string]] : []), ...(can('hr.leaves.view') ? [['leaves', 'أرصدة الإجازات'] as [string, string]] : []), ['files', 'المرفقات'], ['account', 'حساب الدخول'], ...(can('hr.audit.view') ? [['log', 'سجل الملف'] as [string, string]] : [])];
  const qFields: Field[] = [{ key: 'degreeId', label: 'المؤهل', type: 'select', options: active(o, 'DEGREE', form?.kind === 'q' ? form.row?.degreeId : null) }, { key: 'title', label: 'اسم الشهادة', help: 'مثال: دكتوراه في هندسة البرمجيات' }, { key: 'generalSpecialty', label: 'الاختصاص العام' }, { key: 'fineSpecialty', label: 'الاختصاص الدقيق' }, { key: 'institution', label: 'الجامعة أو الجهة المانحة' }, { key: 'country', label: 'البلد' }, { key: 'grantedAt', label: 'تاريخ المنح', type: 'date' }, { key: 'grade', label: 'التقدير' }, { key: 'note', label: 'ملاحظات', type: 'area' }];
  const rFields: Field[] = [{ key: 'kind', label: 'النوع', type: 'select', options: Object.entries(o.recordKinds), none: null }, { key: 'title', label: 'العنوان' }, { key: 'organization', label: 'الجهة', full: true }, { key: 'fromDate', label: 'من', type: 'date' }, { key: 'toDate', label: 'إلى', type: 'date' }, { key: 'details', label: 'تفاصيل', type: 'area' }];
  const isAdmin = user?.role === 'SYSTEM_ADMIN' || user?.role === 'SUPER_ADMIN';
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}
      <Block>
        <Bar>
          <Button onClick={onBack}>رجوع للقائمة</Button>
          <Typography component="h2" sx={{ fontWeight: 800, fontSize: 19 }}>{p.fullName}</Typography><Chip size="small" label={p.names.status ?? '—'} color={EFFECT_TINT[p.effect]} /><Note>{[p.number, CATEGORY[p.category], p.names.jobTitle ?? p.names.classification].filter(Boolean).join(' — ')}</Note>
          <Box sx={{ flex: 1 }} />{p.manager && <Button size="small" onClick={() => onOpen(p.manager!.id)}>ملف مديره المباشر</Button>}{manage && <Button variant="contained" onClick={() => setForm({ kind: 'edit' })}>تعديل الملف</Button>}
        </Bar>
        <Tabs value={tab} onChange={(_, v: string) => setTab(v)} variant="scrollable" allowScrollButtonsMobile>{tabs.map(([k, l]) => <Tab key={k} value={k} label={l} />)}</Tabs>
      </Block>
      {tab === 'info' && <><ProfileInfo p={p} />{s(p.note) && <Block title="ملاحظات"><Typography sx={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{s(p.note)}</Typography></Block>}</>}
      {tab === 'academic' && <ProfileAcademic p={p} edit={manage ? { q: (row) => setForm({ kind: 'q', row }), r: (row) => setForm({ kind: 'r', row }), delQ: (x) => { if (window.confirm(`حذف «${x.title}»؟`)) void act(() => send('delete', `/employees/${id}/qualifications/${x.id}`), 'حُذف المؤهل.'); }, delR: (x) => { if (window.confirm(`حذف «${x.title}»؟`)) void act(() => send('delete', `/employees/${id}/records/${x.id}`), 'حُذف السجل.'); } } : undefined} />}
      {tab === 'jobs' && <><DecisionsPanel o={o} can={can} employee={{ id, name: p.fullName }} onChanged={reload} /><ContractsPanel o={o} can={can} employee={{ id, name: p.fullName }} /></>}
      {tab === 'leaves' && <BalancesPanel can={can} employee={{ id, name: p.fullName }} />}
      {tab === 'files' && <Block title="مرفقات الملف"><HrFiles kind="employees" id={id} canEdit={manage} /></Block>}
      {tab === 'account' && (
        <>
          <Block title="حساب الدخول">
            <Note>الملف الوظيفي مستقل عن الحساب: فك الربط أو إيقاف الحساب لا يحذف شيئاً من الملف، والصلاحيات تُمنح من «الأدوار والصلاحيات» ولا تتبع التصنيف الوظيفي.</Note>
            {p.user ? <Info items={[['الاسم في الحساب', p.user.displayName], ['اسم الدخول', p.user.username], ['نوع الحساب', p.user.role.name], ['حالة الحساب', <Chip key="c" size="small" label={ACCOUNT[p.user.status] ?? 'غير فعّال'} color={p.user.status === 'ACTIVE' ? 'success' : 'warning'} />], ['آخر دخول', p.user.lastLoginAt ? p.user.lastLoginAt.slice(0, 10) : 'لم يدخل بعد']]} /> : <Typography sx={{ fontSize: 14 }}>لا يوجد حساب مرتبط بهذا الموظف.</Typography>}
            <Bar>
              {can('hr.accounts.manage') && <Button variant="outlined" onClick={() => { setHit(null); setLink(link === 'account' ? null : 'account'); }}>{p.user ? 'ربط بحساب آخر' : 'ربط بحساب موجود'}</Button>}
              {can('hr.accounts.manage') && p.user && <Button color="error" onClick={() => { if (window.confirm('فك ربط الحساب عن الملف؟ الحساب نفسه يبقى كما هو.')) void act(() => send('put', `/employees/${id}/account`, { userId: null }), 'فُك الربط.'); }}>فك الربط</Button>}
              {isAdmin && p.user && p.user.id !== user?.id && <Button color={p.user.status === 'ACTIVE' ? 'warning' : 'success'} onClick={() => { const on = p.user!.status !== 'ACTIVE'; if (window.confirm(on ? 'تفعيل حساب الدخول؟' : 'إيقاف حساب الدخول؟ يبقى الملف الوظيفي كاملاً.')) void act(() => apiClient.patch(`/users/${p.user!.id}/status`, { status: on ? 'ACTIVE' : 'SUSPENDED' }), on ? 'فُعّل الحساب.' : 'أُوقف الحساب.'); }}>{p.user.status === 'ACTIVE' ? 'إيقاف الحساب' : 'تفعيل الحساب'}</Button>}
            </Bar>
            {link === 'account' && <Bar><Box sx={{ flex: 1, minWidth: 240 }}><AsyncPick label="ابحث باسم صاحب الحساب" min={2} value={hit} onChange={setHit} find={async (q) => (await apiClient.get<Array<{ id: string; name: string; username: string | null; role: string }>>(`/hr/accounts/search${query({ q })}`)).data.map((u) => ({ id: u.id, name: u.name, hint: [u.username, u.role].filter(Boolean).join(' — ') }))} /></Box><Button variant="contained" disabled={!hit} onClick={() => { void act(() => send('put', `/employees/${id}/account`, { userId: hit!.id }), 'رُبط الحساب.'); setLink(null); }}>ربط</Button></Bar>}
          </Block>
          {p.category === 'ACADEMIC' && (
            <Block title="الربط بسجل المدرّسين">
              <Note>الربط بسجل المدرّس يجعل شعبه ومحاضراته تُحتسب في عبئه التدريسي تلقائياً.</Note>
              <Typography sx={{ fontSize: 14 }}>{p.teacher ? `مرتبط بالمدرّس: ${p.teacher.name}` : 'غير مرتبط.'}</Typography>
              {manage && <Bar><Button variant="outlined" onClick={() => { setHit(null); setLink(link === 'teacher' ? null : 'teacher'); }}>{p.teacher ? 'تغيير المدرّس' : 'ربط بمدرّس'}</Button>{p.teacher && <Button color="error" onClick={() => { if (window.confirm('فك الربط؟ لن تُحتسب شعبه في العبء بعد ذلك.')) void act(() => send('put', `/employees/${id}/teacher`, { teacherId: null }), 'فُك الربط.'); }}>فك الربط</Button>}</Bar>}
              {link === 'teacher' && <Bar><Box sx={{ flex: 1, minWidth: 240 }}><AsyncPick label="ابحث باسم المدرّس" value={hit} onChange={setHit} find={async (q) => (await apiClient.get<Array<{ id: string; name: string; specialization: string | null }>>(`/hr/teachers/search${query({ q })}`)).data.map((t) => ({ id: t.id, name: t.name, hint: t.specialization }))} /></Box><Button variant="contained" disabled={!hit} onClick={() => { void act(() => send('put', `/employees/${id}/teacher`, { teacherId: hit!.id }), 'رُبط المدرّس.'); setLink(null); }}>ربط</Button></Bar>}
            </Block>
          )}
        </>
      )}
      {tab === 'log' && <Log id={id} />}
      {form?.kind === 'edit' && <FormDialog wide title={`تعديل ملف ${p.fullName}`} fields={employeeFields(o, p as Values)} initial={{ ...p, managerIdName: p.manager?.fullName }} onClose={() => setForm(null)} onSave={async (v) => { await send('patch', `/employees/${id}`, cleanEmployee(o, v)); fb.setOk('حُفظ الملف.'); reload(); }} />}
      {form?.kind === 'q' && <FormDialog title={form.row ? 'تعديل مؤهل' : 'إضافة مؤهل'} fields={qFields} initial={{ ...form.row }} onClose={() => setForm(null)} onSave={async (v) => { await send(form.row ? 'put' : 'post', `/employees/${id}/qualifications${form.row ? `/${form.row.id}` : ''}`, v); reload(); }} />}
      {form?.kind === 'r' && <FormDialog title={form.row ? 'تعديل سجل' : 'إضافة سجل'} fields={rFields} initial={form.row ? { ...form.row } : { kind: 'TEACHING' }} onClose={() => setForm(null)} onSave={async (v) => { await send(form.row ? 'put' : 'post', `/employees/${id}/records${form.row ? `/${form.row.id}` : ''}`, v); reload(); }} />}
    </Box>
  );
}

function Log({ id }: { id: string }) {
  const { data, err } = useGet<AuditView>(`/audit${query({ entityId: id })}`);
  if (err) return <Alert severity="error" inline>{err}</Alert>; if (!data) return <Busy />;
  return <Block title="من عدّل على هذا الملف"><AuditRows rows={data.rows} /></Block>;
}
export function AuditRows({ rows }: { rows: AuditView['rows'] }) {
  return (
    <Grid heads={['التاريخ', 'المنفّذ', 'العملية', 'ما الذي تغيّر']} count={rows.length} empty="لا توجد تعديلات مسجّلة.">
      {rows.map((r) => <tr key={r.id}><td style={{ whiteSpace: 'nowrap' }}>{new Date(r.at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}</td><td>{r.by}</td><td><b>{actionLabel(r.action)}</b>{r.summary && <Box>{r.summary}</Box>}</td><td>{r.changes.length ? r.changes.map((c, i) => <Box key={i}><b>{c.label}:</b> {changeText(c)}</Box>) : '—'}</td></tr>)}
    </Grid>
  );
}
