import { useState } from 'react';
import { Box, Button, Checkbox, Chip, Tab, Tabs, TextField, Typography } from '@mui/material';
import InsightsRoundedIcon from '@mui/icons-material/InsightsRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { call, useApi } from '../../api/useApi';
import { studentStatusLabel } from '../../api/students';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, Export, Grid, Note, Pick, Search } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';

interface Slice { students: number; passRate: number | null; attendance: number | null; atRisk: number; high: number; sections: number; noTeacher: number; noLectures: number; sheetsPublished: number; sheetsLate: number }
interface Overview { absenceFrom: number; limitsMissing: boolean; filters: { colleges: Array<[string, string]>; programs: Array<{ id: string; name: string; collegeId: string | null }> }; totals: Slice & { lateRequests: number; openAppeals: number; byStatus: Array<{ status: string; count: number }> }; rows: Array<Slice & { id: string; name: string; college: string }> }
interface Warnings { canNotify: boolean; total: number; rows: Array<{ studentId: string; universityId: string; name: string; program: string; hasAccount: boolean; high: boolean; risks: Array<{ kind: string; high: boolean; text: string }>; lastSent: string | null }> }
const pct = (n: number | null) => (n === null ? '—' : `${n}%`);
const KINDS: Array<[string, string]> = [['HIGH', 'الأعلى خطورة'], ['ABSENCE', 'الغياب'], ['STANDING', 'المعدل'], ['FAILED', 'الرسوب'], ['UNREGISTERED', 'لم يسجّل']];

const Stat = ({ label, value, note, bad }: { label: string; value: string | number; note?: string; bad?: boolean }) => (
  <Block><Box><Typography color="text.secondary" sx={{ fontSize: 12.5 }}>{label}</Typography><Typography sx={{ fontSize: 24, fontWeight: 800 }} color={bad ? 'error.main' : undefined}>{value}</Typography>{note && <Note>{note}</Note>}</Box></Block>
);

// مؤشرات الأداء والإنذارات المبكرة ضمن نطاق المستخدم (كليته أو قسمه).
export default function InsightsPage() {
  const [tab, setTab] = useState(0); const [f, setF] = useState({ collegeId: '', programId: '', absence: '15' });
  const { data, err } = useApi<Overview>(`/insights${query(f)}`); const t = data?.totals;
  return (
    <Box>
      <PageHeader icon={<InsightsRoundedIcon />}><Box><Typography variant="h5">مؤشرات الأداء والإنذارات المبكرة</Typography><Typography sx={{ fontSize: 13, color: 'text.secondary' }}>الفصول الجارية ضمن نطاقك، دون بيانات مالية</Typography></Box></PageHeader>
      <Box sx={{ display: 'grid', gap: 2 }}>
        <Bar>
          <Pick label="الكلية" value={f.collegeId} onChange={(v) => setF({ ...f, collegeId: v, programId: '' })} all="كل الكليات" width={200} options={data?.filters.colleges ?? []} />
          <Pick label="البرنامج" value={f.programId} onChange={(v) => setF({ ...f, programId: v })} all="كل البرامج" width={220} options={(data?.filters.programs ?? []).filter((p) => !f.collegeId || p.collegeId === f.collegeId).map((p) => [p.id, p.name])} />
          <TextField size="small" type="number" label="تنبيه الغياب من (%)" value={f.absence} onChange={(e) => setF({ ...f, absence: e.target.value })} sx={{ width: 160 }} slotProps={{ htmlInput: { min: 1, max: 100 } }} />
        </Bar>
        {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
        {data?.limitsMissing && <Alert inline severity="info">حدّ الإنذار الأكاديمي أو نسبة الحرمان غير محدَّدة لبعض البرامج في «الإعدادات الأكاديمية»، فلا تُحسب إنذاراتها كاملة.</Alert>}
        <Tabs value={tab} onChange={(_, v: number) => setTab(v)}><Tab label="المؤشرات" /><Tab label={`الإنذارات المبكرة${t ? ` (${t.atRisk})` : ''}`} /></Tabs>
        {tab === 0 && data && t && (
          <>
            <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' } }}>
              <Stat label="الطلاب المستمرون" value={t.students} note={t.byStatus.filter((s) => s.status !== 'CONTINUING').map((s) => `${studentStatusLabel(s.status)}: ${s.count}`).join(' · ')} />
              <Stat label="نسبة النجاح" value={pct(t.passRate)} note="من كل النتائج المنشورة" />
              <Stat label="نسبة الحضور" value={pct(t.attendance)} note="من المحاضرات المسجَّلة" />
              <Stat label="طلاب يحتاجون متابعة" value={t.atRisk} note={`${t.high} بخطورة عالية`} bad={t.high > 0} />
              <Stat label="شعب بلا مدرّس" value={t.noTeacher} note={`من ${t.sections} شعبة فيها طلاب`} bad={t.noTeacher > 0} />
              <Stat label="شعب بلا حضور مسجَّل" value={t.noLectures} note="خلال آخر 14 يوماً" />
              <Stat label="كشوف علامات متأخرة" value={t.sheetsLate} note={`نُشر ${t.sheetsPublished} من ${t.sections}`} bad={t.sheetsLate > 0} />
              <Stat label="طلبات طلاب متأخرة" value={t.lateRequests} note={`${t.openAppeals} اعتراض قيد الدراسة`} bad={t.lateRequests > 0} />
            </Box>
            <Block title="مقارنة البرامج" action={<Export title="مؤشرات الأداء حسب البرنامج" heads={['البرنامج', 'الكلية', 'الطلاب', 'النجاح %', 'الحضور %', 'يحتاجون متابعة', 'خطورة عالية', 'الشعب', 'بلا مدرّس', 'كشوف متأخرة']} rows={() => data.rows.map((r) => [r.name, r.college, r.students, r.passRate ?? '', r.attendance ?? '', r.atRisk, r.high, r.sections, r.noTeacher, r.sheetsLate])} />}>
              <Grid heads={['البرنامج', 'الطلاب', 'النجاح', 'الحضور', 'يحتاجون متابعة', 'الشعب', 'بلا مدرّس', 'كشوف متأخرة']} count={data.rows.length} empty="لا توجد برامج فيها طلاب ضمن نطاقك.">
                {data.rows.map((r) => <tr key={r.id}><td><b>{r.name}</b><Note>{r.college}</Note></td><td>{r.students}</td><td>{pct(r.passRate)}</td><td>{pct(r.attendance)}</td><td>{r.atRisk}{r.high > 0 && <Note>{r.high} عالية</Note>}</td><td>{r.sections}</td><td>{r.noTeacher}</td><td>{r.sheetsLate}</td></tr>)}
              </Grid>
            </Block>
          </>
        )}
        {tab === 1 && <WarningsTab filter={f} />}
      </Box>
    </Box>
  );
}

function WarningsTab({ filter }: { filter: { collegeId: string; programId: string; absence: string } }) {
  const fb = useFeedback(); const [kind, setKind] = useState(''); const [search, setSearch] = useState(''); const [picked, setPicked] = useState<Set<string>>(new Set());
  const { data, err, reload } = useApi<Warnings>(`/insights/warnings${query({ ...filter, kind, search })}`);
  const shown = data?.rows ?? []; const chosen = shown.filter((r) => picked.has(r.studentId)); const all = shown.length > 0 && chosen.length === shown.length;
  const send = async () => {
    if (!window.confirm(`إرسال التنبيه لـ ${chosen.length} طالب ولمرشديهم؟`)) return;
    await fb.run(async () => { const r = await call<{ students: number; advisors: number; noAccount: number }>('post', '/insights/warnings/notify', { studentIds: chosen.map((x) => x.studentId), absence: filter.absence }); fb.setOk(`وصل التنبيه إلى ${r.students} طالب و${r.advisors} مرشد.${r.noAccount ? ` ${r.noAccount} طالب بلا حساب دخول.` : ''}`); setPicked(new Set()); reload(); });
  };
  return (
    <Block title={data ? `الطلاب (${data.total})` : undefined} action={<>{data?.canNotify && <Button size="small" variant="contained" disabled={!chosen.length} onClick={() => void send()}>تنبيه المحدَّدين ({chosen.length})</Button>}<Export title="الإنذارات المبكرة" heads={['الرقم الجامعي', 'الطالب', 'البرنامج', 'الأسباب', 'آخر تنبيه']} rows={() => shown.map((r) => [r.universityId, r.name, r.program, r.risks.map((x) => x.text).join('، '), r.lastSent ?? ''])} /></>}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <Bar><Pick label="السبب" value={kind} onChange={setKind} options={KINDS} /><Search onChange={setSearch} /></Bar>
      {!data && !err && <Busy />}
      {data && (
        <Grid heads={[...(data.canNotify ? [<Checkbox key="all" size="small" checked={all} onChange={() => setPicked(all ? new Set() : new Set(shown.map((r) => r.studentId)))} slotProps={{ input: { 'aria-label': 'تحديد الكل' } }} />] : []), 'الطالب', 'البرنامج', 'الأسباب', 'آخر تنبيه']} count={shown.length} empty="لا يوجد طلاب يحتاجون متابعة بهذه المعايير.">
          {shown.map((r) => (
            <tr key={r.studentId}>
              {data.canNotify && <td><Checkbox size="small" checked={picked.has(r.studentId)} onChange={() => setPicked((o) => { const n = new Set(o); if (!n.delete(r.studentId)) n.add(r.studentId); return n; })} slotProps={{ input: { 'aria-label': `تحديد ${r.name}` } }} /></td>}
              <td><b>{r.name}</b><Note>{r.universityId}{r.hasAccount ? '' : ' · بلا حساب دخول'}</Note></td><td>{r.program}</td>
              <td><Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>{r.risks.map((x) => <Chip key={x.text} size="small" color={x.high ? 'error' : 'warning'} variant={x.high ? 'filled' : 'outlined'} label={x.text} sx={{ height: 'auto', '& .MuiChip-label': { whiteSpace: 'normal', py: 0.4 } }} />)}</Box></td><td>{r.lastSent ?? '—'}</td>
            </tr>
          ))}
        </Grid>
      )}
      <Note>تنبيه للمتابعة فقط ولا يترتب عليه حرمان أو قرار. الغياب يُحسب بعد 3 محاضرات مسجَّلة على الأقل.</Note>
    </Block>
  );
}
