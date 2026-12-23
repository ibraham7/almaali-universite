import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Tab, Tabs, Typography } from '@mui/material';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { Block, Busy, DateInput, Grid, Info, Note } from './HrKit';
import { useFeedback } from './useFeedback';
import { fmt, localDay, query, useGet, type BalanceRow, type LeaveRow, type LeaveType, type LoadRow, type LoadView, type MonthRow, type Profile, type Slip, termName } from './hrApi';
import { ProfileAcademic, ProfileInfo } from './EmployeeProfile';
import { BalanceGrid, LeaveDialog, LeaveForm, LeaveGrid } from './LeavesTab';
import { DaysGrid, MonthInfo } from './AttendanceTab';
import { LoadDetails } from './LoadTab';
import { DetailLines } from './SalariesTab';

interface Me { profile: Profile | null; teaches?: boolean; inbox: number; balances?: BalanceRow[]; requests?: LeaveRow[]; types?: LeaveType[] }
// صفحة الموظف نفسه: ملفه للاطلاع، وإجازاته، ودوامه، وعبؤه، وقسائم راتبه، وما ينتظر اعتماده.
export default function MyFilePage() {
  const [params, setParams] = useSearchParams(); const { data: me, err, reload } = useGet<Me>('/me'); const fb = useFeedback(); const [adding, setAdding] = useState(false); const [openId, setOpenId] = useState<string | null>(null); const [again, setAgain] = useState<LeaveRow | null>(null);
  if (err && !me) return <Alert inline severity="error">{err}</Alert>; if (!me) return <Busy />;
  const p = me.profile; const tabs: Array<[string, string]> = [...(p ? [['info', 'ملفي'], ['leaves', 'إجازاتي'], ['attendance', 'دوامي'], ...(me.teaches ? [['load', 'عبئي التدريسي']] : []), ['slips', 'قسائم الراتب']] as Array<[string, string]> : []), ['approvals', `بانتظار اعتمادي${me.inbox ? ` (${me.inbox})` : ''}`]];
  const wanted = params.get('tab') ?? ''; const tab = tabs.some(([k]) => k === wanted) ? wanted : tabs[0][0]; const row = me.requests?.find((r) => r.id === openId);
  return (
    <Box>
      <PageHeader icon={<BadgeRoundedIcon />}><Box><Typography variant="h4" component="h1">ملفي الوظيفي</Typography><Typography color="text.secondary" sx={{ fontSize: 14 }}>{p ? [p.fullName, p.number, p.names.jobTitle ?? p.names.classification].filter(Boolean).join(' — ') : 'لا يوجد ملف وظيفي مرتبط بحسابك'}</Typography></Box></PageHeader>
      {fb.node}{!p && <Box sx={{ mb: 2 }}><Alert inline severity="info">لا يوجد ملف وظيفي مرتبط بحسابك. إن كنت موظفاً راجع الموارد البشرية لربطه.</Alert></Box>}
      <Box sx={{ mb: 2 }}><Tabs value={tab} onChange={(_, v: string) => setParams({ tab: v })} variant="scrollable" allowScrollButtonsMobile>{tabs.map(([k, l]) => <Tab key={k} value={k} label={l} />)}</Tabs></Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        {tab === 'info' && p && <><Note>لتصحيح أي معلومة راجع الموارد البشرية.</Note><ProfileInfo p={p} /><ProfileAcademic p={p} /></>}
        {tab === 'leaves' && p && <><Block title={`رصيدي ${new Date().getFullYear()}`} action={<Button variant="contained" onClick={() => setAdding(true)}>طلب إجازة أو إذن</Button>}><BalanceGrid rows={me.balances ?? []} /></Block><Block title="طلباتي"><LeaveGrid own rows={me.requests ?? []} onOpen={(r) => setOpenId(r.id)} empty="لم تقدّم أي طلب بعد." /></Block></>}
        {tab === 'attendance' && p && <MyAttendance />}{tab === 'load' && p && <MyLoad />}{tab === 'slips' && p && <MySlips />}{tab === 'approvals' && <Inbox onChanged={reload} />}
      </Box>
      {adding && <LeaveForm types={me.types ?? []} onClose={() => setAdding(false)} onDone={(m, id) => { fb.setOk(m); reload(); setOpenId(id); }} />}
      {again && <LeaveForm types={me.types ?? []} row={again} onClose={() => setAgain(null)} onDone={(m) => { fb.setOk(m); reload(); }} />}
      {row && <LeaveDialog row={row} canEditFiles canCancel="own" onResubmit={() => { setAgain(row); setOpenId(null); }} onChanged={(m) => { if (m) fb.setOk(m); reload(); }} onClose={() => setOpenId(null)} />}
    </Box>
  );
}
function MyAttendance() {
  const [month, setMonth] = useState(localDay().slice(0, 7)); const { data, err } = useGet<{ row: MonthRow | null }>(month ? `/me/attendance${query({ month })}` : null);
  return <Block title="دوامي" action={<DateInput type="month" label="الشهر" value={month} onChange={setMonth} />}>{err && <Alert inline severity="error">{err}</Alert>}{!data && !err ? <Busy /> : data?.row ? <><MonthInfo r={data.row} /><DaysGrid days={data.row.days ?? []} /></> : <Note>لا توجد بيانات لهذا الشهر.</Note>}</Block>;
}
function MyLoad() {
  const { data, err } = useGet<{ term: LoadView['term']; row: LoadRow | null }>('/me/load');
  return <Block title={`عبئي التدريسي${data?.term ? ` — ${termName(data.term)}` : ''}`}>{err && <Alert inline severity="error">{err}</Alert>}{!data && !err ? <Busy /> : data?.row ? <><Info items={[['النصاب', data.row.quota === null ? 'غير محدد' : `${fmt(data.row.quota)} ساعة`], ['المجموع', `${fmt(data.row.total)} ساعة`]]} /><LoadDetails row={data.row} /></> : <Note>لا يوجد فصل مفتوح.</Note>}</Block>;
}
function MySlips() {
  const { data, err } = useGet<Slip[]>('/me/slips');
  return <Block title="قسائم الراتب">{err && <Alert inline severity="error">{err}</Alert>}{!data && !err ? <Busy /> : <Grid heads={['الشهر', 'الأساسي', 'البدلات', 'الضريبة', 'استقطاع السلف', 'حسميات', 'الصافي', 'التفصيل']} count={data?.length ?? 0} empty="لا توجد كشوف رواتب معتمدة لك بعد.">{data?.map((s) => <tr key={s.month}><td>{s.month}</td><td>{fmt(s.basic)}</td><td>{fmt(s.allowances)}</td><td>{fmt(s.tax)}</td><td>{fmt(s.advanceRecovery)}</td><td>{fmt(s.otherDeductions)}</td><td><b>{fmt(s.net)}</b></td><td><DetailLines details={s.details} /></td></tr>)}</Grid>}</Block>;
}
function Inbox({ onChanged }: { onChanged: () => void }) {
  const { data, err, reload } = useGet<LeaveRow[]>('/me/inbox'); const [openId, setOpenId] = useState<string | null>(null); const fb = useFeedback(); const row = data?.find((r) => r.id === openId);
  return <Block title="طلبات بانتظار اعتمادي">{fb.node}{err && <Alert inline severity="error">{err}</Alert>}{!data && !err ? <Busy /> : <LeaveGrid rows={data ?? []} onOpen={(r) => setOpenId(r.id)} empty="لا يوجد ما ينتظر قرارك." />}{row && <LeaveDialog row={row} canEditFiles={false} onChanged={(m) => { if (m) fb.setOk(m); reload(); onChanged(); }} onClose={() => setOpenId(null)} />}</Block>;
}
